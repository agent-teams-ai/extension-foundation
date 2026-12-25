import { Effect } from "effect"
import type { StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { StateRef, StateValue } from "../ports/installation.ts"
import { currentValue, findState } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

export function readState(states: States, ref: StateRef): Effect.Effect<StateValue, StorageFailure | ValueFailure> {
  return Effect.flatMap(findState(states, ref), (target) => currentValue(states, target))
}
