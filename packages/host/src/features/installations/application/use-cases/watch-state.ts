import { Effect, RcMap } from "effect"
import type { Scope } from "effect"
import type { StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { StateRef, StateValue } from "../ports/installation.ts"
import type { Subscription } from "../records/cells.ts"
import { currentValue, findState } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"

export function watchState(
  states: States,
  ref: StateRef,
  listener: () => void,
): Effect.Effect<{ readonly read: () => StateValue }, StorageFailure | ValueFailure, Scope.Scope> {
  return Effect.gen(function* () {
    const target = yield* findState(states, ref)
    const cell = yield* RcMap.get(states.memory.cells, target.key)
    // Under the permit no write of this process can slip between the reading and `current`.
    const first = yield* cell.semaphore.withPermit(
      Effect.gen(function* () {
        const value = cell.current ?? (yield* currentValue(states, target))
        cell.current = value
        cell.initial = target.declared.initial
        return value
      }),
    )
    const subscription: Subscription = { listener }
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        cell.listeners.add(subscription)
      }),
      () =>
        Effect.sync(() => {
          cell.listeners.delete(subscription)
        }),
    )
    return { read: () => cell.current ?? first }
  })
}
