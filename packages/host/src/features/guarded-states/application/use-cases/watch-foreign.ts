import type { Json } from "@extension-foundation/core"
import { Effect, Exit, Queue, Scope } from "effect"
import { readForeign } from "./read-foreign.ts"
import { resolveForeign } from "../records/foreign.ts"
import type { Foreign } from "./read-foreign.ts"
import type { Guard } from "../records/rights-check.ts"
import type { CallFailure, Changes } from "../ports/neighbours.ts"
interface Observer { readonly value: (value: Json) => void; readonly refused: (failure: CallFailure) => void }
const notify = (run: () => void) => Effect.sync(run).pipe(Effect.catchCause((cause) => Effect.logError("foreign state listener failed", cause)))
/** Subscribe first; every value follows a fresh decision, including a delayed initial read. */
export const watchForeign = (guard: Guard, grants: Changes, foreign: Foreign, observer: Observer) => Effect.gen(function* () {
  const parent = yield* Effect.scope
  const scope = yield* Scope.fork(parent)
  const queue = yield* Queue.sliding<void>(1)
  let revision = 0
  let closed = false
  const isClosed = () => closed
  yield* Effect.addFinalizer(() => Effect.sync(() => { closed = true }))
  const changed = () => { revision += 1; Queue.offerUnsafe(queue, void 0) }
  const revocation = guard.revocation({ area: foreign.area, plugin: foreign.caller.plugin })
  yield* Scope.provide(grants.changes(foreign.area, changed), scope)
  const bound = yield* resolveForeign(guard, foreign).pipe(Effect.mapError(() => guard.failures.call("unavailable", "later")))
  const subscribe = guard.states.watch(bound.ref, changed)
  yield* Scope.provide(subscribe, scope).pipe(Effect.mapError(() => guard.failures.call("failed", "later")))
  const deliver = Effect.gen(function* () {
    for (;;) {
      if (isClosed()) {return}
      const before = revision
      const value = yield* readForeign(guard, { ...foreign, bound, revocation })
      if (isClosed()) {return}
      if (before !== revision) {continue}
      yield* notify(() => { if (!isClosed()) {observer.value(value)} })
      yield* Queue.take(queue)
    }
  }).pipe(Effect.catch((failure) => Effect.gen(function* () {
    if (isClosed()) {return}
    closed = true
    yield* Scope.close(scope, Exit.void)
    yield* notify(() => { observer.refused(failure) })
  })))
  yield* Effect.forkIn(deliver, parent)
})
