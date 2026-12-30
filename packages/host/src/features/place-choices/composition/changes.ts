import { Effect } from "effect"

/** A scoped, named invalidation; listeners run after the owner's write lock is released. */
export const changesOf = (name: string) => {
  const listeners = new Map<string, Set<() => void>>()
  return {
    watch: (area: string, listener: () => void) => Effect.acquireRelease(
      Effect.sync(() => {
        const set = listeners.get(area) ?? new Set<() => void>()
        set.add(listener)
        listeners.set(area, set)
      }),
      () => Effect.sync(() => {
        const set = listeners.get(area)
        set?.delete(listener)
        if (set?.size === 0) {listeners.delete(area)}
      }),
    ),
    emit: (area: string) => Effect.suspend(() => Effect.forEach([...(listeners.get(area) ?? [])], (listener) =>
      Effect.suspend(() => listeners.get(area)?.has(listener) === true ? Effect.sync(listener) : Effect.void).pipe(
        Effect.catchCause((cause) => Effect.logError(`${name} listener failed`, cause)),
      ), { discard: true })),
  }
}
