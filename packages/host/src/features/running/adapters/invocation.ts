import { randomUUID } from "node:crypto"
import { Clock, Context, Effect, Fiber } from "effect"
import type { BoundInvocation, InvocationOutcome, ModuleEntry, UpdateRuntime } from "live-module-updates"
import type { CallFailure, Failures, Invocation, PluginInstance } from "../application/ports/instance.ts"
import type { Admission, CapturedCall, RootLease } from "../application/ports/invocation.ts"

interface Call {
  readonly kind: "call"
  readonly contribution: string
  readonly invocation: Invocation
  readonly admission: Admission
  readonly signal: AbortSignal
}
interface Capture {
  readonly kind: "capture"
  readonly bind: (continuation: BoundInvocation<Args, unknown>, executionId: string, endAuthority: () => void) => void
  readonly released: Promise<void>
  readonly lifetime?: RootLease
}
export type Args = [request: Call | Capture]
export interface InvocationOwner {
  readonly context: Context.Context<never>
  readonly failures: Failures
  readonly abandoned: Set<unknown>
  readonly entered: (root: object, continuation: BoundInvocation<Args, unknown>) => () => void
}

/** LMU owns every real call until its actual callback settles, including abandoned calls. */
export function generationEntry(instance: PluginInstance, owner: InvocationOwner) {
  const executionId = randomUUID()
  const invoke: ModuleEntry<Args, unknown> = (continuation, request) => {
    if (request.kind === "capture") {
      // A nested accepted capture owns its native continuation independently of its parent's raw return.
      const retained = request.lifetime?.retain()
      const leave = retained === undefined ? undefined : owner.entered(retained.identity, continuation)
      let ended = false
      const endAuthority = () => { if (!ended) { ended = true; leave?.(); retained?.release() } }
      request.bind(continuation, executionId, endAuthority)
      return request.released.finally(endAuthority)
    }
    if (!request.admission.admitted() || request.signal.aborted) {
      throw owner.failures.call("unavailable", "later")
    }
    const retained = request.admission.lifetime.retain()
    const leave = owner.entered(request.admission.lifetime.identity, continuation)
    // Retain both owners synchronously before calling any plugin code.
    const work = Promise.resolve().then(() => {
      if (!request.admission.admitted() || request.signal.aborted) { throw owner.failures.call("unavailable", "later") }
      return instance.invoke(request.contribution, { ...request.invocation, lifetime: retained }, request.admission.cause, request.signal)
    })
    return work.finally(() => { leave(); retained.release() })
  }
  return { executionId, invoke }
}

export const outcomeOf = (failures: Failures, outcome: InvocationOutcome<unknown>): Effect.Effect<unknown, CallFailure> => {
  if (outcome.status === "returned") { return Effect.succeed(outcome.value) }
  if (outcome.status === "failed") { return Effect.fail(failures.isCall(outcome.cause) ? outcome.cause : failures.call("failed", "never")) }
  return Effect.fail(failures.call(outcome.reason === "work-capacity" ? "limited" : "unavailable", "later"))
}

/** Caller cancellation bounds observation; it never settles LMU's underlying callback. */
function observed(owner: InvocationOwner, work: Promise<InvocationOutcome<unknown>>, signal: AbortSignal, contribution: string) {
  return Effect.promise(async () => {
    const left = Promise.withResolvers<null>()
    let timer: Fiber.Fiber<void> | undefined
    const abort = () => { timer = Effect.runForkWith(owner.context)(Effect.sleep("5 seconds").pipe(Effect.andThen(Effect.sync(() => { left.resolve(null) })))) }
    signal.addEventListener("abort", abort, { once: true })
    if (signal.aborted) { abort() }
    const result = await Promise.race([work, left.promise])
    signal.removeEventListener("abort", abort)
    if (timer !== undefined) { Effect.runForkWith(owner.context)(Fiber.interrupt(timer)) }
    if (result === null) {
      const debt = Object.freeze({ kind: "call-still-running", contribution })
      owner.abandoned.add(debt)
      void work.finally(() => owner.abandoned.delete(debt))
    }
    return result
  }).pipe(Effect.flatMap(result => result === null || signal.aborted
    ? Effect.fail(owner.failures.call("cancelled", "later")) : outcomeOf(owner.failures, result)))
}

function invokeCaptured(owner: InvocationOwner, continuation: Pick<BoundInvocation<Args, unknown>, "invoke">, plugin: AbortSignal,
  input: Omit<Call, "kind" | "signal">) {
  return Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    controller => Effect.tryPromise({ try: caller => {
      const abort = () => { controller.abort() }
      const sources = [caller, plugin]
      for (const source of sources) { source.addEventListener("abort", abort, { once: true }) }
      if (sources.some(source => source.aborted)) { abort() }
      const work = continuation.invoke({ kind: "call", ...input, signal: controller.signal })
      void work.finally(() => { for (const source of sources) { source.removeEventListener("abort", abort) } })
      return Effect.runPromiseWith(owner.context)(observed(owner, work, controller.signal, input.contribution))
    }, catch: error => owner.failures.isCall(error) ? error : owner.failures.call("failed", "never") }),
    controller => Effect.sync(() => { controller.abort() }),
  )
}

export function invokeDirect(owner: InvocationOwner, continuation: Pick<BoundInvocation<Args, unknown>, "invoke">,
  plugin: AbortSignal, input: Omit<Call, "kind" | "signal">) {
  return invokeCaptured(owner, continuation, plugin, input)
}

/** Only the inert capture entry executes now. No user input reaches plugin code before admission. */
export function captureInvocation(options: {
  readonly installationId: string
  readonly runtime: Pick<UpdateRuntime<Args, unknown>, "invoke">
  readonly owner: InvocationOwner
  readonly plugin: AbortSignal
  readonly deadline: number
  readonly current: (generationId: string) => boolean
  readonly lifetime?: RootLease
}): CapturedCall | undefined {
  const { runtime, owner, plugin, deadline, current } = options
  const released = Promise.withResolvers<void>()
  let bound: BoundInvocation<Args, unknown> | undefined
  let executionId: string | undefined
  let endAuthority: (() => void) | undefined
  let closed = false
  const release = () => { if (!closed) { closed = true; endAuthority?.(); released.resolve() } }
  const work = runtime.invoke({ kind: "capture", released: released.promise, ...(options.lifetime === undefined ? {} : { lifetime: options.lifetime }),
    bind: (continuation, id, end) => { bound = continuation; executionId = id; endAuthority = end } })
  if (bound === undefined || executionId === undefined) { release(); return undefined }
  const continuation = bound
  const timer = Effect.runForkWith(owner.context)(Effect.flatMap(Clock.currentTimeMillis, now => Effect.sleep(Math.max(0, deadline - now))).pipe(Effect.andThen(Effect.sync(release))))
  plugin.addEventListener("abort", release, { once: true })
  void work.finally(() => { plugin.removeEventListener("abort", release); Effect.runForkWith(owner.context)(Fiber.interrupt(timer)) })
  const alive = () => !closed && !plugin.aborted && current(continuation.generationId)
  const call = (contribution: string, invocation: Invocation, admission: Admission) => Effect.suspend(() => alive()
    ? invokeCaptured(owner, continuation, plugin, { contribution, invocation, admission })
    : Effect.fail(owner.failures.call("unavailable", "later")))
  return Object.freeze(Object.assign(call, { installationId: options.installationId, executionId, current: alive, release: Effect.sync(release) }))
}
