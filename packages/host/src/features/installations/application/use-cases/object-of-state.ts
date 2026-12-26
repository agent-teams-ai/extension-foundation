import { Effect } from "effect"
import { objectOfKey } from "../../domain/state-address.ts"
import type { StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { ObjectId, StateRef } from "../ports/installation.ts"
import { findState } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

export function objectOfState(
  states: States,
  ref: StateRef,
): Effect.Effect<ObjectId | undefined, StorageFailure | ValueFailure> {
  return Effect.gen(function* () {
    const { declared, ref: pinned } = yield* findState(states, ref)
    if (declared.for !== "object") {
      return void 0
    }
    const object = objectOfKey(declared, pinned.itemKey)
    if ("problems" in object) {
      return yield* states.records.failures.value(ref.state, object.problems)
    }
    return object
  })
}
