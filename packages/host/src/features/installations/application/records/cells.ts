import type { Json, Manifest } from "@extension-foundation/core"
import { Effect, RcMap, Semaphore } from "effect"
import type { Scope } from "effect"
import type { StateValue } from "../ports/installation.ts"

export interface Subscription {
  readonly owner: { readonly installationId: string; readonly generationId: string; readonly data: string }
  readonly listener: () => void
}
/** One per record key while somebody writes or watches it. */
export interface Cell {
  readonly semaphore: Semaphore.Semaphore
  readonly listeners: Set<Subscription>
  /** The last written value; kept once somebody watched or wrote. */
  current: StateValue | undefined
  initial: Json
}
/** What the module keeps in memory. */
export interface StateMemory {
  readonly watchEpoch: Map<string, symbol>
  readonly staging: Set<string>
  readonly cells: RcMap.RcMap<string, Cell>
  readonly live: Map<string, Cell>
  readonly session: Map<string, StateValue>
  /** A manifest never changes, so it is parsed once for each area and digest. */
  readonly manifests: Map<string, Manifest>
}

export const makeStateMemory: Effect.Effect<StateMemory, never, Scope.Scope> = Effect.gen(function* () {
  const live = new Map<string, Cell>()
  const cells = yield* RcMap.make({
    lookup: (key: string) =>
      Effect.acquireRelease(
        Effect.map(Semaphore.make(1), (semaphore) => {
          const cell: Cell = {
            semaphore,
            listeners: new Set(),
            current: undefined,
            initial: null,
          }
          live.set(key, cell)
          return cell
        }),
        (cell) =>
          Effect.sync(() => {
            if (live.get(key) === cell) {
              live.delete(key)
            }
          }),
      ),
  })
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      for (const cell of live.values()) {
        cell.listeners.clear()
      }
    }),
  )
  return { watchEpoch: new Map(), staging: new Set(), cells, live, session: new Map(), manifests: new Map() }
})

/** Calls the listeners one by one; a throwing one is reported and does not stop the others. */
export const notify = (cell: Cell): Effect.Effect<void> =>
  Effect.forEach(
    [...cell.listeners],
    (subscription) =>
      Effect.suspend(() =>
        cell.listeners.has(subscription)
          ? Effect.sync(subscription.listener).pipe(
              Effect.catchCause((cause) => Effect.logError("state listener failed", cause)),
            )
          : Effect.void,
      ),
    { discard: true },
  )

export type Publish = (value: StateValue, initial: Json) => void

/**
 * Runs the change alone for its key and uninterruptibly, then notifies if it published a value,
 * also when the caller was interrupted meanwhile.
 */
export const changeCell = <A, E>(cell: Cell, change: (publish: Publish) => Effect.Effect<A, E>): Effect.Effect<A, E> =>
  Effect.suspend(() => {
    let published = false
    const publish: Publish = (value, initial) => {
      cell.current = value
      cell.initial = initial
      published = true
    }
    return cell.semaphore
      .withPermit(Effect.uninterruptible(change(publish)))
      .pipe(Effect.ensuring(Effect.suspend(() => (published ? notify(cell) : Effect.void))))
  })
