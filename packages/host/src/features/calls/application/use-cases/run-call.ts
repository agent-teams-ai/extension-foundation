import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape } from "../ports/call.ts"
import { captureCall } from "../records/call-entry.ts"

/** Host calls capture at their entry; a page never has access to this unbound path. */
export function runCall<Failure extends CallFailureShape>(dependencies: CallDependencies<Failure>, request: Request): Effect.Effect<Json, Failure> {
  return Effect.scoped(Effect.suspend(() => {
    const run = (captured: { readonly call: Effect.Effect<Json, Failure>; readonly current: () => boolean; readonly finalize?: (value: Json) => Json }) =>
      Effect.map(captured.call, (value) => ({ value, current: captured.current, finalize: captured.finalize }))
    const prepared = dependencies.actions.prepareWait(request)
    if (prepared === undefined) {return Effect.flatMap(captureCall(dependencies, { request, source: { current: () => true }, allowCollect: true }), run)}
    return Effect.flatMap(dependencies.deadline.within(prepared.wait, request.cause.deadline,
      () => dependencies.refused({ code: "timeout", retry: "later" })), ready =>
      ready && prepared.current()
        ? Effect.flatMap(captureCall(dependencies, { request, source: prepared, allowCollect: true }), run)
        : Effect.fail(dependencies.refused({ code: dependencies.now() >= request.cause.deadline ? "timeout" : "unavailable", retry: "later" })))
  })).pipe(Effect.flatMap(({ value, current, finalize }) => finalize === undefined ? Effect.succeed(value) : current()
    ? Effect.succeed(finalize(value))
    : Effect.fail(dependencies.refused({ code: "unavailable", retry: "later" }))))
}
