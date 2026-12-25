import type { Json } from "@extension-foundation/core"
import { Deferred, Effect, Exit, Fiber } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { CallFailure } from "../ports/failures.ts"
import { invoke, report } from "./context.ts"
import type { Activity } from "./context.ts"
import { isJson } from "./values.ts"
import type { Matches } from "./values.ts"

export interface Chain {
  readonly activity: Activity
  readonly strict: boolean
  readonly input: Matches
  readonly output: Matches
  readonly wraps: readonly Participant[]
  readonly terminal: (input: Json) => Effect.Effect<Json, CallFailure>
}

interface Asked {
  readonly value: unknown
  readonly resolve: (output: Json) => void
  readonly reject: (error: unknown) => void
}

// The callback of a wrapper is a promise; its request is carried into the fiber of the operation.
const channel = (chain: Chain, participant: Participant, run: (effect: Effect.Effect<void>) => void) => {
  const asked = Deferred.makeUnsafe<void>()
  const state: { request?: Asked; answered: boolean } = { answered: false }
  const next = (value: Json): Promise<Json> => {
    if (state.answered || state.request !== undefined) {
      run(report(chain.activity, "next-called-twice", { contribution: participant.id }))
      return Promise.reject(chain.activity.failures.call("failed", "never"))
    }
    const { promise, resolve, reject } = Promise.withResolvers<Json>()
    // A wrapper that does not wait for the answer must not leave an unhandled rejection.
    void Promise.allSettled([promise])
    state.request = { value, resolve, reject }
    Deferred.doneUnsafe(asked, Effect.void)
    return promise
  }
  return { asked, state, next }
}

const failed = (chain: Chain, participant: Participant, then: Effect.Effect<Json, CallFailure>) => {
  if (chain.strict) {
    return Effect.fail(chain.activity.failures.call("failed", "never", { reason: "wrapper-failed" }))
  }
  return Effect.andThen(report(chain.activity, "wrapper-skipped", { contribution: participant.id }), then)
}

/** After `next` the operation is done: its result stands whatever the wrapper does with it. */
const conclude = (
  chain: Chain,
  participant: Participant,
  inner: Exit.Exit<Json, CallFailure>,
  answer: Exit.Exit<unknown, CallFailure>,
) =>
  Effect.gen(function* () {
    // A refusal or an error inside is what the caller gets, whatever the wrapper returns.
    const received = yield* inner
    const contribution = participant.id
    if (Exit.isFailure(answer)) {
      yield* report(chain.activity, "wrapper-failed", { contribution })
      return received
    }
    if (!chain.output(answer.value)) {
      yield* report(chain.activity, "bad-wrapper-result", { contribution })
      return received
    }
    return structuredClone(answer.value)
  })

const around = (chain: Chain, index: number, participant: Participant, input: Json): Effect.Effect<Json, CallFailure> =>
  Effect.gen(function* () {
    const services = yield* Effect.context()
    const { asked, state, next } = channel(chain, participant, Effect.runForkWith(services))
    const fiber = yield* Effect.forkChild(invoke(chain.activity, participant, { input: structuredClone(input), next }))
    yield* Effect.raceFirst(Deferred.await(asked), Effect.asVoid(Fiber.await(fiber)))
    const request = state.request
    const skip = () => failed(chain, participant, wrapped(chain, index + 1, input))
    if (request === undefined) {
      state.answered = true
      return yield* skip()
    }
    const value = request.value
    if (!isJson(value) || !chain.input(value)) {
      request.reject(chain.activity.failures.call("failed", "never", { reason: "invalid-input" }))
      yield* Fiber.interrupt(fiber)
      // Interrupted on purpose: a later timeout must not name it.
      chain.activity.busy.delete(participant.id)
      state.answered = true
      return yield* skip()
    }
    const inner = yield* Effect.exit(wrapped(chain, index + 1, structuredClone(value)))
    if (Exit.isSuccess(inner)) {
      request.resolve(structuredClone(inner.value))
    } else {
      request.reject(chain.activity.failures.call("failed", "never"))
    }
    const answer = yield* Fiber.await(fiber)
    state.answered = true
    return yield* conclude(chain, participant, inner, answer)
  })

/** The wrappers from `index` on around the terminal step; the first one is outermost. */
export function wrapped(chain: Chain, index: number, input: Json): Effect.Effect<Json, CallFailure> {
  const participant = chain.wraps.at(index)
  return participant === undefined ? chain.terminal(input) : around(chain, index, participant, input)
}
