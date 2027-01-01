import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Effect, Option } from "effect"
import type { Access, Failures, ObjectId, Rights, States, StateRef, ValueFailure } from "../ports/neighbours.ts"

export interface Guard {
  readonly revocation: (key: { readonly area: string; readonly plugin: string }) => number
  readonly states: States
  readonly rights: Rights
  readonly access: Access
  readonly failures: Failures
}

const answerWait = "5 seconds"

// The key is read once: the right is asked and the record is read for the same data.
export const pinned = (guard: Guard, ref: StateRef): Effect.Effect<StateRef, ValueFailure> =>
  ref.itemKey === undefined
    ? Effect.succeed(ref)
    : Effect.try({
        try: () => ({ ...ref, itemKey: JSON.parse(canonicalJson(ref.itemKey as Json)) as Json }),
        catch: () => guard.failures.value(ref.state, ["key is not JSON data"]),
      })

// Anything but exactly one yes is a refusal: an error, another answer or no answer in time.
export const allowed = (guard: Guard, ref: StateRef, question: { readonly effect: "read" | "change"; readonly object: ObjectId }) =>
  Effect.tryPromise(() =>
    guard.rights.may(ref.subject, ref.key.area, [{ action: ref.state, ...question }]),
  ).pipe(
    Effect.timeoutOption(answerWait),
    Effect.map((found) => {
      const answer = Option.getOrUndefined(found)
      return Array.isArray(answer) && answer.length === 1 && answer.at(0) === true
    }),
    Effect.catch(() => Effect.succeed(false)),
  )

export const guardedRef = (guard: Guard, given: StateRef, effect: "read" | "change") =>
  Effect.gen(function* () {
    const ref = yield* pinned(guard, given)
    const object = yield* guard.states.objectOf(ref)
    if (object !== undefined && !(yield* allowed(guard, ref, { effect, object }))) {
      return yield* guard.failures.value(ref.state, ["no right"])
    }
    return { ref, object }
  })
