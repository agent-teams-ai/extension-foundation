import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape } from "../ports/call.ts"
import { captureCall } from "../records/call-entry.ts"

/** Host calls capture at their entry; a page never has access to this unbound path. */
export function runCall<Failure extends CallFailureShape>(dependencies: CallDependencies<Failure>, request: Request): Effect.Effect<Json, Failure> {
  return Effect.scoped(Effect.flatMap(captureCall(dependencies, { request, source: { current: () => true } }), (captured) => captured.call))
}
