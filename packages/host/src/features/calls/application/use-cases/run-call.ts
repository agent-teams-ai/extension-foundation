import { attempt } from "@extension-foundation/core"
import type { Json, JsonSchema } from "@extension-foundation/core"
import { Effect, Exit, Fiber } from "effect"
import type { Scope } from "effect"
import { admit, applicationRefusal, checkOutput, LONG_DEADLINE_MS, refusals } from "../../domain/call-order.ts"
import type { Refusal, Target } from "../../domain/call-order.ts"
import type { AccessPort, Request } from "../ports/access.ts"
import type { ActionsPort } from "../ports/actions.ts"
import type { CapabilitiesPort } from "../ports/capabilities.ts"

export interface Deadline {
  readonly passed: (at: number) => Effect.Effect<boolean>
  readonly after: (milliseconds: number) => Effect.Effect<number>
  /** Interrupts `work` at `at` and fails with `late` instead. */
  readonly within: <A, E, L>(work: Effect.Effect<A, E>, at: number, late: () => L) => Effect.Effect<A, E | L>
}

export interface CallDependencies<Failure> {
  readonly actions: ActionsPort<Failure>
  readonly access: AccessPort
  readonly capabilities: CapabilitiesPort
  readonly deadline: Deadline
  readonly refused: (refusal: Refusal) => Failure
  /** Long work lives here, not in the fiber of its caller. */
  readonly scope: Scope.Scope
}

function findTarget<Failure>(dependencies: CallDependencies<Failure>, request: Request): Target | undefined {
  const capability = dependencies.capabilities.list().find((entry) => entry.id === request.target)
  if (capability !== undefined) {
    return { kind: "capability", input: capability.input, output: capability.output, long: false }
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
  schema: JsonSchema,
): Effect.Effect<Json, Failure> {
  return Effect.gen(function* () {
    const deadline = yield* dependencies.deadline.after(LONG_DEADLINE_MS)
    const run = dependencies.actions.run({ ...request, cause: { ...request.cause, deadline } })
    // The run takes hold of its root before the caller can leave.
    const work = checked(dependencies, run, schema)
    const fiber = yield* Effect.forkIn(work, dependencies.scope, { startImmediately: true })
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

export function runCall<Failure>(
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
    if (target.kind === "capability") {
      return yield* checked(dependencies, runCapability(dependencies, accepted, decision.limits), target.output)
    }
    return yield* target.long
      ? runLong(dependencies, accepted, target.output)
      : checked(dependencies, dependencies.actions.run(accepted), target.output)
  })
}
