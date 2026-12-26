import { attempt } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Effect, Exit, Fiber } from "effect"
import { admit, applicationRefusal, checkOutput, LONG_DEADLINE_MS, refusals } from "../../domain/call-order.ts"
import type { Refusal, Target } from "../../domain/call-order.ts"
import type { Allowed, Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape } from "../ports/call.ts"
import { filterList } from "./filter-list.ts"
import { recordCall } from "./record-call.ts"

function findTarget<Failure>(dependencies: CallDependencies<Failure>, request: Request): Target | undefined {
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
  dependencies: CallDependencies<Failure>,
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
  dependencies: CallDependencies<Failure>,
  request: Request,
  limits: readonly Json[],
): Effect.Effect<Json, Failure> {
  const { area, caller, cause: { activity, subject, deadline } } = request
  const origin = { activity, subject, area, limits, ...(caller === undefined ? {} : { caller }) }
  const work = Effect.tryPromise({
    try: (signal) => answerOf(() =>
      dependencies.capabilities.run(request.target, request.input, { ...origin, signal })),
    catch: () => dependencies.refused(refusals.failed),
  }).pipe(Effect.flatMap((answer) =>
    "refusal" in answer ? Effect.fail(dependencies.refused(answer.refusal)) : Effect.succeed(answer.value)))
  return dependencies.deadline.within(work, deadline, () => dependencies.refused(refusals.timeout))
}

// A decision that breaks never allows; one that does not come in time is a timeout.
function decide<Failure>(dependencies: CallDependencies<Failure>, request: Request) {
  const decision = Effect.suspend(() => dependencies.access.decide(request)).pipe(
    Effect.catchDefect(() => Effect.succeed({ allowed: false, retry: "never" } as const)),
  )
  return dependencies.deadline.within(decision, request.cause.deadline, () => dependencies.refused(refusals.timeout))
}

// The caller waits only until its own deadline; leaving does not stop the work.
function runLong<Failure>(
  dependencies: CallDependencies<Failure>,
  request: Request,
  work: (request: Request) => Effect.Effect<Json, Failure>,
): Effect.Effect<Json, Failure> {
  return Effect.gen(function* () {
    const deadline = yield* dependencies.deadline.after(LONG_DEADLINE_MS)
    const whole = work({ ...request, cause: { ...request.cause, deadline } })
    const fiber = yield* Effect.forkIn(whole, dependencies.scope, { startImmediately: true })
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
  dependencies: CallDependencies<Failure>,
  request: Request,
  target: Target,
  decision: Allowed,
): Effect.Effect<Json, Failure> {
  // Suspended: nothing of the target starts before the history has its "started".
  const run = Effect.suspend(() =>
    target.kind === "capability"
      ? runCapability(dependencies, request, decision.limits)
      : dependencies.actions.run(request))
  return Effect.flatMap(dependencies.deadline.passed(request.cause.deadline), (late) =>
    late
      ? Effect.fail(dependencies.refused(refusals.timeout))
      : checked(dependencies, run, target.output).pipe(
        Effect.flatMap(filterList(dependencies, request, target, decision.objects)),
      ))
}

// Steps 6a and 8 around the work of a target that may change, send or run.
function execute<Failure extends CallFailureShape>(
  dependencies: CallDependencies<Failure>,
  accepted: Request,
  target: Target,
  decision: Allowed,
): Effect.Effect<Json, Failure> {
  const changes = target.effect !== "read"
  const { cause } = accepted
  // A nested change is an activity of its own, so the application can tell two of them apart.
  const nested = changes && cause.depth > 0
  const request = nested ? { ...accepted, cause: { ...cause, activity: dependencies.newActivity() } } : accepted
  const work = (running: Request) => {
    const performed = perform(dependencies, running, target, decision)
    const recorded = { request: running, target, ...(nested ? { outer: cause.activity } : {}) }
    return changes ? recordCall(dependencies, recorded, performed) : performed
  }
  return target.long ? runLong(dependencies, request, work) : work(request)
}

export function runCall<Failure extends CallFailureShape>(
  dependencies: CallDependencies<Failure>,
  request: Request,
): Effect.Effect<Json, Failure> {
  return Effect.gen(function* () {
    const refuse = (refusal: Refusal) => Effect.fail(dependencies.refused(refusal))
    const admitted = admit(request.input, request.cause.depth, () => findTarget(dependencies, request))
    if ("refusal" in admitted) {
      return yield* refuse(admitted.refusal)
    }
    const { input, target } = admitted
    const accepted = { ...request, input }
    const decision = yield* decide(dependencies, accepted)
    if (!decision.allowed) {
      return yield* refuse({ ...refusals.denied, retry: decision.retry })
    }
    if (yield* dependencies.deadline.passed(accepted.cause.deadline)) {
      return yield* refuse(refusals.timeout)
    }
    return yield* execute(dependencies, accepted, target, decision)
  })
}
