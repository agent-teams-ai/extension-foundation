import { Clock, Effect, Option } from "effect"
import type { BoundInvocation } from "live-module-updates"
import type { Args } from "./invocation.ts"

/** Temporary copying hold only. Publication/adoption fences are owned separately. */
export function invocationGate() {
  const roots = new Map<object, Set<BoundInvocation<Args, unknown>>>()
  const drained = new Set<() => void>()
  const reopened = new Set<() => void>()
  const maxWaiting = 1000
  let held: object | undefined
  let stopped = false
  const available = (): boolean => !stopped && held === undefined
  const release = () => { held = undefined; for (const resolve of reopened) { resolve() } reopened.clear() }
  return {
    entered: (root: object, continuation: BoundInvocation<Args, unknown>) => {
      const current = roots.get(root) ?? new Set<BoundInvocation<Args, unknown>>()
      current.add(continuation)
      roots.set(root, current)
      return () => {
        current.delete(continuation)
        if (current.size === 0 && roots.get(root) === current) { roots.delete(root) }
        if (roots.size === 0) { for (const resolve of drained) { resolve() } drained.clear() }
      }
    },
    continuation: (root: object) => [...(roots.get(root) ?? [])].at(-1),
    blocked: () => held !== undefined || stopped,
    stop: () => { stopped = true; release() },
    hold: (wait: number) => Effect.acquireRelease(
      Effect.sync(() => { if (held !== undefined || stopped) { return } const token = {}; held = token; return token }),
      acquired => Effect.sync(() => { if (acquired !== undefined && held === acquired) { release() } }),
    ).pipe(Effect.flatMap(acquired => acquired === undefined ? Effect.succeed(false) : Effect.promise(() => {
      if (roots.size === 0) { return Promise.resolve(true) }
      const idle = Promise.withResolvers<boolean>()
      const resolve = () => { idle.resolve(true) }
      drained.add(resolve)
      return idle.promise.finally(() => drained.delete(resolve))
    }).pipe(Effect.timeoutOption(wait), Effect.map(Option.isSome),
      Effect.tap(ok => Effect.sync(() => { if (!ok && held === acquired) { release() } }))))),
    wait: (root: object, deadline: number) => Effect.gen(function* () {
      if (stopped) { return false }
      if (held === undefined || roots.has(root)) { return true }
      const left = deadline - (yield* Clock.currentTimeMillis)
      if (left <= 0) { return false }
      if (reopened.size >= maxWaiting) { return false }
      const ready = Promise.withResolvers<void>()
      const resolve = () => { ready.resolve() }
      reopened.add(resolve)
      yield* Effect.promise(() => ready.promise).pipe(Effect.timeoutOption(left),
        Effect.ensuring(Effect.sync(() => reopened.delete(resolve))))
      return available()
    }),
  }
}
export type InvocationGate = ReturnType<typeof invocationGate>
