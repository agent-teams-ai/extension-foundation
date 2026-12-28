import { Effect, Exit, Semaphore } from "effect"
import type { Source, SourceVersion } from "../ports/sources.ts"
import type { Failures, PackageFailure } from "../ports/failures.ts"

/** Cache belongs to one immutable adapter registry, never a global authority context. */
export const sourceVersions = (sources: ReadonlyMap<string, Source>, failures: Failures) => {
  const permits = Semaphore.makeUnsafe(4)
  const cache = new Map<string, Effect.Effect<readonly SourceVersion[], PackageFailure>>()
  return (reference: string, signal: AbortSignal): Effect.Effect<readonly SourceVersion[], PackageFailure> =>
    Effect.gen(function*() {
      const name = reference.slice(0, reference.indexOf(":"))
      const source = sources.get(name)
      if (source === undefined) {return yield* Effect.fail(failures.refuse("unknown-source"))}
      if (source.versions === undefined) {return []}
      const versions = source.versions
      const request = Effect.gen(function*() {
        // Acquire interruptibly, but transfer custody to the actual Promise atomically.
        return yield* Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
          yield* restore(Semaphore.take(permits, 1))
          const controller = new AbortController()
          const pending = yield* Effect.sync(() => {
            try { return Promise.resolve(versions(reference, controller.signal)) }
            catch (cause) { return Promise.reject(cause) }
          })
          const settled = pending.finally(() => {
            // Only synchronous semaphore bookkeeping, no independent fiber or runtime.
            Effect.runSync(Semaphore.release(permits, 1))
          })
          // Observe rejection even if cancellation wins before the waiter starts.
          void settled.catch(() => {})
          // Install the finalizer while masked, outside the restored wait: cancellation
          // may already be pending and skip tryPromise.try entirely.
          return yield* restore(Effect.tryPromise({
            try: async () => {
              const result = await settled
              if (result.length > 100000 || JSON.stringify(result).length > 10 * 1024 * 1024) {throw failures.refuse("too-large")}
              return Object.freeze(result.map((item) => Object.freeze({ ...item })))
            },
            catch: (cause) => failures.known(cause) ?? failures.refuse("offline"),
          })).pipe(Effect.onInterrupt(() => Effect.sync(() => { controller.abort() })))
        }))
      }).pipe(Effect.timeoutOrElse({ duration: "10 seconds", orElse: () => Effect.fail(failures.refuse("offline")) }))
      // A custom source must explicitly identify a safe, tenant-specific identity.
      const key = source.versionKey === undefined ? undefined : `${name}:${yield* Effect.try({
        try: () => source.versionKey?.(reference), catch: () => failures.refuse("offline"),
      })}`
      if (signal.aborted) {return yield* Effect.interrupt}
      if (key === undefined) {return yield* Effect.raceFirst(request, aborted(signal))}
      let cached = cache.get(key)
      if (cached === undefined) {
        cached = yield* Effect.cachedWithTTL(request, (exit) => Exit.isSuccess(exit) ? "1 hour" : 0)
        if (cache.size >= 1000) {cache.delete(cache.keys().next().value ?? "")}
        cache.set(key, cached)
      }
      return yield* Effect.raceFirst(cached, aborted(signal))
    })
}

const aborted = (signal: AbortSignal): Effect.Effect<never> => Effect.callback((resume) => {
  const cancel = () => { resume(Effect.interrupt) }
  if (signal.aborted) { cancel(); return }
  signal.addEventListener("abort", cancel, { once: true })
  return Effect.sync(() => { signal.removeEventListener("abort", cancel) })
})
