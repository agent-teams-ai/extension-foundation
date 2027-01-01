import { Effect } from "effect"
import type { StorageFailure } from "../ports/failures.ts"

/** Custody of actual storage writes, including after an Effect observer was interrupted. */
export interface Writes {
  readonly pending: Map<string, Set<Promise<void>>>
  readonly failed: Map<string, StorageFailure>
  changed: (key: string, revoked: boolean) => void
  invalidated: (key: string) => void
  readonly revoking: Set<string>
}

export const hasWrites = (writes: Writes, matches: (key: string) => boolean): boolean =>
  [...writes.pending.keys()].some(matches)

/** Wait outside the owner's write permit. A lost reply is reported before the next fresh read. */
export const awaitWrites = (writes: Writes, matches: (key: string) => boolean): Effect.Effect<void, StorageFailure> =>
  Effect.gen(function* () {
    while (hasWrites(writes, matches)) {
      const pending = [...writes.pending].filter(([key]) => matches(key)).flatMap(([, promises]) => [...promises])
      yield* Effect.promise(() => Promise.all(pending))
    }
    for (const [key, failure] of writes.failed) {
      if (matches(key)) { writes.failed.delete(key); return yield* Effect.fail(failure) }
    }
  })

export function retainWrite<A>(input: {
  readonly writes: Writes
  readonly key: string
  readonly run: () => Promise<A>
  readonly completed: (value: A) => boolean
  readonly failed: (cause: unknown) => StorageFailure
}): Promise<A> {
  const { writes, key } = input
  const revoked = writes.revoking.has(key)
  const pending = writes.pending.get(key) ?? new Set<Promise<void>>()
  writes.pending.set(key, pending)
  // The admission is registered before invoking storage, including a synchronously throwing adapter.
  const promise = Promise.resolve().then(input.run)
  const completed = (value: A): void => {
    if (input.completed(value)) {writes.changed(key, revoked)}
  }
  const failed = (cause: unknown): void => {
    writes.failed.set(key, input.failed(cause))
    writes.invalidated(key)
    // An explicit revocation with a lost reply may already have committed. Stale authority fails closed.
    if (revoked) {writes.changed(key, true)}
  }
  const recordFailure = (cause: unknown): void => { writes.failed.set(key, input.failed(cause)); writes.invalidated(key) }
  const owned = promise.then(completed, failed).catch(recordFailure).finally(() => {
    pending.delete(owned)
    if (pending.size === 0) {writes.pending.delete(key)}
  })
  pending.add(owned)
  return promise
}
