import type { Json } from "@extension-foundation/core"
import { Effect, Option } from "effect"
import type { Caller, Cause, StateRef } from "../ports/neighbours.ts"
import { allowed, pinned } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"
const answerWait = "5 seconds"

export interface Foreign {
  readonly area: string
  readonly caller: Caller
  readonly state: string
  readonly itemKey: Json | undefined
  readonly cause: Cause
}

// A refusal of `access` keeps its `retry`; an `access` that fails or does not answer refuses for good.
const decide = (guard: Guard, foreign: Foreign) => {
  const { area, caller, state, itemKey, cause } = foreign
  return guard.access.decide({ area, target: state, input: itemKey ?? null, caller, cause }).pipe(
    Effect.timeoutOption(answerWait),
    Effect.catchDefect(() => Effect.succeed(Option.none())),
    Effect.flatMap((found) => {
      const decision = Option.getOrUndefined(found)
      if (decision?.allowed === true) {
        return Effect.void
      }
      return Effect.fail(guard.failures.call("denied", decision?.retry ?? "never"))
    }),
  )
}

// The owner of a state is named by the first two segments of its ID.
const foreignRef = (foreign: Foreign): StateRef => {
  const { area, state, itemKey, cause } = foreign
  const plugin = state.split("/").slice(0, 2).join("/")
  const ref = { key: { area, plugin }, state, subject: cause.subject }
  return itemKey === undefined ? ref : { ...ref, itemKey }
}

export const readForeign = (guard: Guard, foreign: Foreign) =>
  Effect.gen(function* () {
    const ref = yield* pinned(guard, foreignRef(foreign))
    yield* decide(guard, { ...foreign, itemKey: ref.itemKey })
    const object = yield* guard.states.objectOf(ref)
    if (object !== undefined && !(yield* allowed(guard, ref, { effect: "read", object }))) {
      return yield* guard.failures.call("denied", "never")
    }
    return (yield* guard.states.read(ref)).value
  }).pipe(
    Effect.catchTags({
      StorageFailed: () => Effect.fail(guard.failures.call("failed", "later")),
      InvalidValue: () => Effect.fail(guard.failures.call("failed", "never")),
    }),
  )
