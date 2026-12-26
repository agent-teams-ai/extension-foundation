import { Effect, Exit, Queue, Scope } from "effect"
import type { ObjectId, StateRef } from "../ports/neighbours.ts"
import { allowed, guardedRef } from "../records/rights-check.ts"
import type { Guard } from "../records/rights-check.ts"

interface Watched {
  readonly ref: StateRef
  readonly object: ObjectId
  readonly listener: () => void
}

// The listener below runs later than the change, after the right was asked again; `read` answers what was allowed.
const watchObject = (guard: Guard, watched: Watched) =>
  Effect.gen(function* () {
    const { ref, object, listener } = watched
    const scope = yield* Effect.scope
    const source = yield* Scope.fork(scope)
    const changes = yield* Queue.sliding<void>(1)
    const inner = yield* guard.states
      .watch(ref, () => {
        Queue.offerUnsafe(changes, void 0)
      })
      .pipe(Effect.provideService(Scope.Scope, source))
    let last = inner.read()
    const deliver = Effect.gen(function* () {
      for (;;) {
        yield* Queue.take(changes)
        if (!(yield* allowed(guard, ref, { effect: "read", object }))) {
          return yield* Scope.close(source, Exit.void)
        }
        last = inner.read()
        yield* Effect.sync(listener).pipe(Effect.catchCause((cause) => Effect.logError("state listener failed", cause)))
      }
    })
    yield* Effect.forkIn(deliver, scope)
    return { read: () => last }
  })

export const watchGuarded = (guard: Guard, ref: StateRef, listener: () => void) =>
  Effect.flatMap(guardedRef(guard, ref, "read"), ({ ref: checked, object }) =>
    object === undefined
      ? guard.states.watch(checked, listener)
      : watchObject(guard, { ref: checked, object, listener }),
  )
