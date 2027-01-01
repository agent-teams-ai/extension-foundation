import { Effect } from "effect"

/** A scoped, named invalidation; listeners run after the owner's write lock is released. */
export const changesOf = (name: string) => {
  const listeners = new Map<string, Set<{ readonly listener: () => void }>>()
  return {
    watch: (area: string, listener: () => void) => Effect.acquireRelease(
      Effect.sync(() => {
        const set = listeners.get(area) ?? new Set<{ readonly listener: () => void }>()
        const subscription = { listener }
        set.add(subscription)
        listeners.set(area, set)
        return subscription
      }),
      (subscription) => Effect.sync(() => {
        const set = listeners.get(area)
        set?.delete(subscription)
        if (set?.size === 0) {listeners.delete(area)}
      }),
    ).pipe(Effect.asVoid),
    emit: (area: string) => Effect.suspend(() => Effect.forEach([...(listeners.get(area) ?? [])], (subscription) =>
      Effect.suspend(() => listeners.get(area)?.has(subscription) === true ? Effect.sync(subscription.listener) : Effect.void).pipe(
        Effect.catchCause((cause) => Effect.logError(`${name} listener failed`, cause)),
      ), { discard: true })),
  }
}
