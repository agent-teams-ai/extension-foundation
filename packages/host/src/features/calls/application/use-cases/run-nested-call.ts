import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape, RootLease } from "../ports/call.ts"
import { refusals } from "../../domain/call-order.ts"
import { captureCall } from "../records/call-entry.ts"

/** Host-private nested entry: a missing or stale proof is refused, never replaced by a root lookup. */
export function runNestedCall<Failure extends CallFailureShape>(dependencies: CallDependencies<Failure>, request: Request, lifetime: RootLease | null | undefined, authority?: () => boolean): Effect.Effect<Json, Failure> {
  if (lifetime === undefined || lifetime === null) {return Effect.fail(dependencies.refused(refusals.unavailable))}
  return Effect.scoped(Effect.flatMap(captureCall(dependencies, { request, source: { current: () => true }, lifetime, ...(authority === undefined ? {} : { authority }) }), (captured) => captured.call))
}
