import { attempt, canonicalJson, withoutTexts } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Effect, Exit, Fiber } from "effect"
import { admit, applicationRefusal, checkOutput, LONG_DEADLINE_MS, refusals } from "../../domain/call-order.ts"
import type { Refusal, Target } from "../../domain/call-order.ts"
import type { Allowed, Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape, RootLease } from "../ports/call.ts"
import { filterList } from "../use-cases/filter-list.ts"
import { recordCall } from "../use-cases/record-call.ts"

interface Entry<Failure> {
  readonly target: Target
  readonly current: () => boolean
  readonly finalize?: (value: Json) => Json
  readonly run: (request: Request, lifetime: RootLease) => Effect.Effect<Json, Failure>
  readonly detach: () => void
  readonly release: Effect.Effect<void>
}
interface AdmittedDependencies<Failure> extends CallDependencies<Failure> { readonly entry: Entry<Failure>; readonly lifetime: RootLease; readonly executionDeadline: number; readonly authority?: () => boolean }

function findTarget<Failure>(dependencies: CallDependencies<Failure>, request: Pick<Request, "area" | "target">): Target | undefined {
  const capability = dependencies.capabilities.list().find((entry) => entry.id === request.target)
  if (capability !== undefined) {
    const { input, output, effect, object, returns, listed } = capability
    return {
      kind: "capability", input, output, effect, long: false,
      ...(object === undefined ? {} : { object }),
      ...(returns === undefined ? {} : { returns }),
      ...(listed === undefined ? {} : { listed }),
    }
  }
  const operation = dependencies.actions.describe(request.area, request.target)
  return operation === undefined ? undefined : { kind: "operation", ...operation }
}

const checked = <Failure>(
  dependencies: AdmittedDependencies<Failure>,
  work: Effect.Effect<Json, Failure>,
  schema: JsonSchema,
): Effect.Effect<Json, Failure> =>
  Effect.flatMap(work, (value) => {
    const answer = checkOutput(value, schema)
    return "refusal" in answer ? Effect.fail(dependencies.refused(answer.refusal)) : Effect.succeed(answer.value)
  })

type Answer = { readonly value: Json } | { readonly refusal: Refusal }

// The application's own coded refusal is an answer; any other rejection stays one.
async function answerOf(run: () => Promise<Json>): Promise<Answer> {
  let rejection: unknown
  const result = await attempt((async () => await run())().catch((error: unknown) => {
    rejection = error
    throw error
  }))
  if (result.ok) {
    return { value: result.value }
  }
  const retry = typeof rejection === "object" && rejection !== null && "retry" in rejection ? rejection.retry : undefined
  return { refusal: applicationRefusal(result.code, retry, result.detail) }
}

function runCapability<Failure>(
  dependencies: AdmittedDependencies<Failure>,
  request: Request,
  limits: readonly Json[],
): Effect.Effect<Json, Failure> {
  const { area, caller, cause: { activity, subject, deadline } } = request
  const origin = { activity, subject, area, limits, ...(request.installationId === undefined ? {} : { installationId: request.installationId }), ...(caller === undefined ? {} : { caller }) }
  const work = Effect.tryPromise({
    try: (signal) => answerOf(() => {
      if (!dependencies.entry.current()) {return Promise.reject(dependencies.refused(refusals.unavailable))}
      const retained = dependencies.lifetime.retain()
      return (async () => await dependencies.capabilities.run(request.target, request.input, { ...origin, signal }))().finally(retained.release)
    }),
    catch: () => dependencies.refused(refusals.failed),
  }).pipe(Effect.flatMap((answer) =>
    "refusal" in answer ? Effect.fail(dependencies.refused(answer.refusal)) : Effect.succeed(answer.value)))
  return dependencies.deadline.within(work, deadline, () => dependencies.refused(refusals.timeout))
}

// A decision that breaks never allows; one that does not come in time is a timeout.
function decide<Failure>(dependencies: AdmittedDependencies<Failure>, request: Request) {
  const decision = Effect.suspend(() => dependencies.access.decide(request, dependencies.authority)).pipe(
    Effect.catchDefect(() => Effect.succeed({ allowed: false, retry: "never" } as const)),
  )
  return dependencies.deadline.within(decision, request.cause.deadline, () => dependencies.refused(refusals.timeout))
}

// The caller waits only until its own deadline; leaving does not stop the work.
function runLong<Failure>(
  dependencies: AdmittedDependencies<Failure>,
  request: Request,
  work: (request: Request, retained: AdmittedDependencies<Failure>) => Effect.Effect<Json, Failure>,
): Effect.Effect<Json, Failure> {
  return Effect.gen(function* () {
    const deadline = dependencies.executionDeadline
    const fiber = yield* Effect.uninterruptible(Effect.gen(function* () {
      const lifetime = dependencies.lifetime.retain()
      dependencies.entry.detach()
      const whole = work({ ...request, cause: { ...request.cause, deadline } }, { ...dependencies, lifetime }).pipe(
        Effect.ensuring(Effect.sync(lifetime.release)), Effect.ensuring(dependencies.entry.release),
      )
      return yield* Effect.forkIn(whole, dependencies.scope, { startImmediately: true })
    }))
    const exit = yield* dependencies.deadline.within(
      Fiber.await(fiber),
      request.cause.deadline,
      () => dependencies.refused(refusals.timeout),
    )
    if (Exit.hasInterrupts(exit)) {
      return yield* Effect.fail(dependencies.refused(refusals.cancelled))
    }
    return yield* exit
  })
}

// Steps 6b to 7a; a start of the history may have used up the time that was left.
function perform<Failure extends CallFailureShape>(
  dependencies: AdmittedDependencies<Failure>,
  request: Request,
  target: Target,
  decision: Allowed,
): Effect.Effect<Json, Failure> {
  // Suspended: nothing of the target starts before the history has its "started".
  const run = Effect.suspend(() => !dependencies.entry.current()
    ? Effect.fail(dependencies.refused(refusals.unavailable))
    : target.kind === "capability"
      ? runCapability(dependencies, request, decision.limits)
      : dependencies.entry.run(request, dependencies.lifetime))
  return Effect.flatMap(dependencies.deadline.passed(request.cause.deadline), (late) =>
    late
      ? Effect.fail(dependencies.refused(refusals.timeout))
      : checked(dependencies, run, target.output).pipe(
        Effect.flatMap(filterList(dependencies, request, target, decision.objects)),
      ))
}

// Steps 6a and 8 around the work of a target that may change, send or run.
function execute<Failure extends CallFailureShape>(
  dependencies: AdmittedDependencies<Failure>,
  accepted: Request,
  target: Target,
  decision: Allowed,
): Effect.Effect<Json, Failure> {
  const changes = target.effect !== "read"
  const { cause } = accepted
  // A nested change is an activity of its own, so the application can tell two of them apart.
  const nested = changes && cause.depth > 0
  const request = nested ? { ...accepted, cause: { ...cause, activity: dependencies.newActivity() } } : accepted
  const work = (running: Request, retained: AdmittedDependencies<Failure>) => {
    const performed = perform(retained, running, target, decision)
    const recorded = { request: running, target, ...(nested ? { outer: cause.activity } : {}) }
    return changes ? recordCall(retained, recorded, performed) : performed
  }
  return target.long ? runLong(dependencies, request, work) : work(request, dependencies)
}

function runAdmitted<Failure extends CallFailureShape>(
  dependencies: AdmittedDependencies<Failure>,
  request: Request,
): Effect.Effect<Json, Failure> {
  return Effect.gen(function* () {
    const refuse = (refusal: Refusal) => Effect.fail(dependencies.refused(refusal))
    if (!dependencies.entry.current()) {return yield* refuse(refusals.unavailable)}
    const admitted = admit(request.input, request.cause.depth, () => dependencies.entry.target)
    if ("refusal" in admitted) {
      return yield* refuse(admitted.refusal)
    }
    const { input, target } = admitted
    const accepted = { ...request, input }
    const decision = yield* decide(dependencies, accepted)
    if (!dependencies.entry.current()) {return yield* refuse(refusals.unavailable)}
    if (!decision.allowed) {
      return yield* refuse({ ...refusals.denied, retry: decision.retry })
    }
    if (yield* dependencies.deadline.passed(accepted.cause.deadline)) {
      return yield* refuse(refusals.timeout)
    }
    const result = yield* execute(dependencies, accepted, target, decision)
    if (dependencies.entry.finalize === undefined) {return result}
    if (!dependencies.entry.current()) {return yield* refuse(refusals.unavailable)}
    return dependencies.entry.finalize(result)
  })
}

/** The captured operation and the current declaration must both match a typed caller's schema. */
function matchesExpected(target: Target, operation: { readonly shape: { readonly input: string; readonly output: string } } | undefined,
  expected: { readonly input: string; readonly output: string } | undefined): boolean {
  return expected === undefined || (target.kind === "operation" && operation !== undefined &&
    operation.shape.input === expected.input && operation.shape.output === expected.output &&
    canonicalJson(withoutTexts(target.input)) === expected.input && canonicalJson(withoutTexts(target.output)) === expected.output)
}

/** Refuse missing captures, incompatible schemas and unsupported collection routes in that order. */
function captureRefusal(target: Target, operation: { readonly shape: { readonly input: string; readonly output: string }; readonly finalize?: (value: Json) => Json } | undefined,
  binding: { readonly expected?: { readonly input: string; readonly output: string }; readonly allowCollect?: true }): Refusal | undefined {
  if (target.kind === "operation" && operation === undefined) {return refusals.unavailable}
  if (!matchesExpected(target, operation, binding.expected)) {return { ...refusals.failed, detail: { reason: "operation-shape-mismatch" } }}
  if (operation?.finalize !== undefined && binding.allowCollect !== true) {return { code: "unsupported", retry: "never", detail: { reason: "collect-route" } }}
  return
}

/** Read the revocation and captured operation only after the source remains current. */
function stillCurrent(binding: { readonly authority?: () => boolean }, target: Target,
  operation: { readonly current: () => boolean } | undefined): boolean {
  return (binding.authority?.() ?? true) && (target.kind === "capability" || operation?.current() === true)
}

/** Observe only leases retained from this captured call; the existing root remains the owner. */
function observeLease(root: RootLease, observe: (settled: Promise<void>) => void): RootLease {
  let count = 0
  let complete!: () => void
  const settled = new Promise<void>((resolve) => { complete = resolve })
  const wrap = (lease: RootLease): RootLease => {
    count += 1
    let released = false
    return Object.freeze({
      identity: lease.identity,
      retain: () => wrap(lease.retain()),
      release: () => {
        if (released) {return}
        lease.release()
        released = true
        count -= 1
        if (count === 0) {complete()}
      },
    })
  }
  const owned = wrap(root)
  try { observe(settled) } catch (error) { owned.release(); throw error }
  return owned
}

/** A view must retain this exact source and operation through every await. */
export function captureCall<Failure extends CallFailureShape>(dependencies: CallDependencies<Failure>, binding: {
  readonly request: Request; readonly source: { readonly current: () => boolean; readonly observeSettlement?: (settled: Promise<void>) => void }; readonly lifetime?: RootLease; readonly expected?: { readonly input: string; readonly output: string }; readonly allowCollect?: true; readonly authority?: () => boolean
}) {
  return Effect.gen(function* () {
    const { request, source } = binding
    const admitted = admit(request.input, request.cause.depth, () => findTarget(dependencies, request))
    if ("refusal" in admitted) { return yield* Effect.fail(dependencies.refused(admitted.refusal)) }
    const { target } = admitted
    const accepted = { ...request, input: admitted.input }
    if (!source.current()) {return yield* Effect.fail(dependencies.refused(refusals.unavailable))}
    // A nested call owns a child of the exact provided proof before native capture or any await.
    const provided = binding.lifetime
    const nested = provided === undefined ? undefined : yield* Effect.acquireRelease(
      Effect.try({ try: () => provided.retain(), catch: () => dependencies.refused(refusals.unavailable) }),
      (lease) => Effect.sync(lease.release),
    )
    const executionDeadline = target.long ? dependencies.now() + LONG_DEADLINE_MS : request.cause.deadline
    const physical = { ...accepted, cause: { ...request.cause, deadline: executionDeadline } }
    let detached = false
    const operation = yield* Effect.acquireRelease(Effect.sync(() => target.kind === "operation"
      ? dependencies.actions.capture(physical, nested === undefined ? {} : { lifetime: nested }) : undefined),
      (captured) => Effect.suspend(() => detached ? Effect.void : captured?.release ?? Effect.void))
    // Collection needs a post-scope publication sweep. View and nested routes
    // remain closed until their own response boundary can perform it.
    const refusal = captureRefusal(target, operation, binding)
    if (refusal !== undefined) {return yield* Effect.fail(dependencies.refused(refusal))}
    if (yield* dependencies.deadline.passed(request.cause.deadline)) {return yield* Effect.fail(dependencies.refused(refusals.timeout))}
    // A late acquired lease remains owned; the deadline fences dispatch, not restoration observation.
    const lifetime = nested ?? (yield* Effect.acquireRelease(
      dependencies.rootLifetime.open(request.area, request.cause.root).pipe(
        Effect.map((lease) => source.observeSettlement === undefined ? lease : observeLease(lease, source.observeSettlement)),
        Effect.mapError(() => dependencies.refused(refusals.failed)),
      ),
      (lease) => Effect.sync(lease.release),
    ))
    if (yield* dependencies.deadline.passed(request.cause.deadline)) {return yield* Effect.fail(dependencies.refused(refusals.timeout))}
    if (!source.current()) {return yield* Effect.fail(dependencies.refused(refusals.unavailable))}
    const current = () => source.current() && stillCurrent(binding, target, operation)
    const entry = { target, current, ...(operation?.finalize === undefined ? {} : { finalize: operation.finalize }), detach: () => { detached = true }, release: operation?.release ?? Effect.void,
      run: (executing: Request, actual: RootLease) => operation?.run(executing, actual) ?? Effect.fail(dependencies.refused(refusals.unavailable)) }
    return { call: runAdmitted({ ...dependencies, entry, lifetime, executionDeadline, ...(binding.authority === undefined ? {} : { authority: binding.authority }) }, accepted), current,
      ...(operation?.finalize === undefined ? {} : { finalize: operation.finalize, retainPublication: () => lifetime.retain() }) }
  })
}
