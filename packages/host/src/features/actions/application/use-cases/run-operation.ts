import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { captureOperation } from "../operation/captured-operation.ts"
import type { Operations } from "../operation/captured-operation.ts"
import type { AccessRequest } from "../ports/access.ts"
import type { RootLease } from "../ports/lifetime.ts"
import type { CallFailure } from "../ports/failures.ts"

/** Trusted Host calls use the same capture and release path at their entry. */
export function runOperation(operations: Operations, request: AccessRequest): Effect.Effect<Json, CallFailure> {
  return Effect.suspend(() => {
    let publication: RootLease | undefined
    return Effect.scoped(Effect.gen(function* () {
    const captured = yield* Effect.acquireRelease(Effect.sync(() => captureOperation(operations, request)), (entry) => entry?.release ?? Effect.void)
    if (captured === undefined) {return yield* Effect.fail(operations.failures.call("unavailable", "later"))}
    const value = yield* operations.deliveries.keeping(request.area, request.cause, (lifetime) => captured.run(request, lifetime).pipe(
      Effect.tap(() => Effect.sync(() => { if (captured.finalize !== undefined) {publication = lifetime.retain()} })),
    ))
    return { value, current: captured.current, finalize: captured.finalize }
  })).pipe(Effect.flatMap(({ value, current, finalize }) => finalize === undefined ? Effect.succeed(value) : current()
    ? Effect.succeed(finalize(value))
    : Effect.fail(operations.failures.call("unavailable", "later"))),
    Effect.ensuring(Effect.sync(() => publication?.release())))
  })
}
