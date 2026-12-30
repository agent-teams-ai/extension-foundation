import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape, RootLease } from "../ports/call.ts"
import { captureCall } from "../records/call-entry.ts"

/** Host calls capture at their entry; a page never has access to this unbound path. */
export function runCall<Failure extends CallFailureShape>(dependencies: CallDependencies<Failure>, request: Request, expected?: { readonly input: string; readonly output: string }): Effect.Effect<Json, Failure> {
  return Effect.suspend(() => {
    let publication: RootLease | undefined
    return Effect.scoped(Effect.suspend(() => {
    const run = (captured: { readonly call: Effect.Effect<Json, Failure>; readonly current: () => boolean; readonly finalize?: (value: Json) => Json; readonly retainPublication?: () => RootLease }) =>
      Effect.flatMap(captured.call, (value) => Effect.try({
        try: () => { publication = captured.retainPublication?.(); return { value, current: captured.current, finalize: captured.finalize } },
        catch: () => dependencies.refused({ code: "unavailable", retry: "later" }),
      }))
    const prepared = dependencies.actions.prepareWait(request)
    const expectation = expected === undefined ? {} : { expected }
    if (prepared === undefined) {return Effect.flatMap(captureCall(dependencies, { request, source: { current: () => true }, allowCollect: true, ...expectation }), run)}
    return Effect.flatMap(dependencies.deadline.within(prepared.wait, request.cause.deadline,
      () => dependencies.refused({ code: "timeout", retry: "later" })), ready =>
      ready && prepared.current()
        ? Effect.flatMap(captureCall(dependencies, { request, source: prepared, allowCollect: true, ...expectation }), run)
        : Effect.fail(dependencies.refused({ code: dependencies.now() >= request.cause.deadline ? "timeout" : "unavailable", retry: "later" })))
  })).pipe(Effect.flatMap(({ value, current, finalize }) => finalize === undefined ? Effect.succeed(value) : current()
    ? Effect.succeed(finalize(value))
    : Effect.fail(dependencies.refused({ code: "unavailable", retry: "later" }))),
    Effect.ensuring(Effect.sync(() => publication?.release())))
  })
}
