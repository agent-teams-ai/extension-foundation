import { Effect } from "effect"
import type { StorageFailure } from "../ports/failures.ts"

/** The question owner retains actual writes after an interrupted public observer. */
export interface Writes {
  readonly pending: Map<string, Set<Promise<void>>>
  readonly failed: Map<string, StorageFailure>
  changed: (key: string) => void
}
export const hasWrites = (writes: Writes, matches: (key: string) => boolean) => [...writes.pending.keys()].some(matches)
export const awaitWrites = (writes: Writes, matches: (key: string) => boolean) => Effect.gen(function* () {
  while (hasWrites(writes, matches)) {
    yield* Effect.promise(() => Promise.all([...writes.pending].filter(([key]) => matches(key)).flatMap(([, work]) => [...work])))
  }
  for (const [key, failure] of writes.failed) {
    if (matches(key)) { writes.failed.delete(key); return yield* Effect.fail(failure) }
  }
})
export function retainWrite<A>(input: {
  readonly writes: Writes; readonly key: string; readonly run: () => Promise<A>
  readonly completed: (value: A) => boolean; readonly failed: (cause: unknown) => StorageFailure
}): Promise<A> {
  const { writes, key } = input
  const pending = writes.pending.get(key) ?? new Set<Promise<void>>()
  writes.pending.set(key, pending)
  const promise = Promise.resolve().then(input.run)
  const completed = (value: A): void => {
    if (input.completed(value)) {writes.changed(key)}
  }
  const recordFailure = (cause: unknown): void => { writes.failed.set(key, input.failed(cause)) }
  const owned = promise.then(completed, recordFailure).catch(recordFailure).finally(() => {
    pending.delete(owned)
    if (pending.size === 0) {writes.pending.delete(key)}
  })
  pending.add(owned)
  return promise
}
