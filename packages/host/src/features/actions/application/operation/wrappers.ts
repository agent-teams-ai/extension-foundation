import type { Json } from "@extension-foundation/core"
import { Clock, Deferred, Effect, Exit, Fiber, Option } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { CallFailure } from "../ports/failures.ts"
import { invoke, permitted, report, stillAdmitted } from "./context.ts"
import type { Activity } from "./context.ts"
import { isJson, sameJson } from "./values.ts"
import type { Matches } from "./values.ts"

/** How long a wrapper has to answer after its `next` has settled. */
const ANSWER_MILLIS = 2_000

export interface Chain {
  readonly activity: Activity
  readonly strict: boolean
  readonly input: Matches
  readonly output: Matches
  readonly wraps: readonly Participant[]
  /** The input of the request: everyone who is to see another one is asked for it first. */
  readonly original: Json
  /** The innermost step has settled: from now on the outcome is known. */
  readonly settle: () => void
  readonly terminal: (input: Json) => Effect.Effect<Json, CallFailure>
}

/** Where the chain is: the next wrapper, its input, and the wrappers that run around it. */
interface Level {
  readonly index: number
  readonly input: Json
  readonly outer: readonly Participant[]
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
  answer: Option.Option<Exit.Exit<unknown, CallFailure>>,
) =>
  Effect.gen(function* () {
    const contribution = participant.id
    if (Option.isNone(answer) || (Exit.isFailure(answer.value) && Exit.isSuccess(inner))) {
      yield* report(chain.activity, "wrapper-failed", { contribution })
      return yield* inner
    }
    // A refusal or an error inside is what the caller gets, whatever the wrapper returns.
    const received = yield* inner
    if (Exit.isFailure(answer.value) || !chain.output(answer.value.value)) {
      yield* report(chain.activity, "bad-wrapper-result", { contribution })
      return received
    }
    return structuredClone(answer.value.value)
  })

// The answer of a wrapper, or nothing when it is still running after its time: it is interrupted then.
const awaitAnswer = (chain: Chain, participant: Participant, fiber: Fiber.Fiber<unknown, CallFailure>) =>
  Effect.gen(function* () {
    const left = chain.activity.cause.deadline - (yield* Clock.currentTimeMillis)
    const millis = Math.max(0, Math.min(ANSWER_MILLIS, left))
    const answer = yield* Effect.timeoutOption(Fiber.await(fiber), millis)
    if (Option.isNone(answer)) {
      yield* Fiber.interrupt(fiber)
      chain.activity.busy.delete(participant.id)
    }
    return answer
  })

// The changed input may be another object: this wrapper and those around it need a grant for it.
const mayPass = (chain: Chain, participants: readonly Participant[], value: Json) =>
  Effect.map(stillAdmitted(chain.activity, participants, value), (granted) => granted.length === participants.length)

const passable = (chain: Chain, participant: Participant, level: Level, value: unknown) =>
  Effect.gen(function* () {
    if (!isJson(value) || !chain.input(value)) {
      return Option.none<Json>()
    }
    const changed = !sameJson(value, level.input)
    const granted = !changed || (yield* mayPass(chain, [...level.outer, participant], value))
    return granted ? Option.some(value) : Option.none<Json>()
  })

const around = (chain: Chain, participant: Participant, level: Level): Effect.Effect<Json, CallFailure> =>
  Effect.gen(function* () {
    const { index, input, outer } = level
    const services = yield* Effect.context()
    const { asked, state, next } = channel(chain, participant, Effect.runForkWith(services))
    const fiber = yield* Effect.forkChild(invoke(chain.activity, participant, { input: structuredClone(input), next }))
    yield* Effect.raceFirst(Deferred.await(asked), Effect.asVoid(Fiber.await(fiber)))
    const request = state.request
    const skip = () => failed(chain, participant, wrapped(chain, { index: index + 1, input, outer }))
    if (request === undefined) {
      state.answered = true
      return yield* skip()
    }
    const value = yield* passable(chain, participant, level, request.value)
    if (Option.isNone(value)) {
      request.reject(chain.activity.failures.call("failed", "never", { reason: "invalid-input" }))
      yield* Fiber.interrupt(fiber)
      // Interrupted on purpose: a later timeout must not name it.
      chain.activity.busy.delete(participant.id)
      state.answered = true
      return yield* skip()
    }
    const further = { index: index + 1, input: structuredClone(value.value), outer: [...outer, participant] }
    const inner = yield* Effect.exit(wrapped(chain, further))
    chain.settle()
    if (Exit.isSuccess(inner)) {
      request.resolve(structuredClone(inner.value))
    } else {
      request.reject(chain.activity.failures.call("failed", "never"))
    }
    const answer = yield* awaitAnswer(chain, participant, fiber)
    state.answered = true
    return yield* conclude(chain, participant, inner, answer)
  })

/** The wrappers from `index` on around the terminal step; the first one is outermost. */
export function wrapped(chain: Chain, level: Level): Effect.Effect<Json, CallFailure> {
  const participant = chain.wraps.at(level.index)
  if (participant === undefined) {
    return chain.terminal(level.input)
  }
  if (sameJson(level.input, chain.original)) {
    return around(chain, participant, level)
  }
  // Admitted for the original input only: asked again before it sees another one.
  return Effect.flatMap(permitted(chain.activity, participant, level.input), (decision) => {
    if (decision.allowed) {
      return around(chain, participant, level)
    }
    return Effect.andThen(
      report(chain.activity, "participant-denied", { contribution: participant.id }),
      wrapped(chain, { ...level, index: level.index + 1 }),
    )
  })
}
