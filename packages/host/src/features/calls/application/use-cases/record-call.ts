import type { Json } from "@extension-foundation/core"
import { Cause as Causes, Effect, Exit, Option } from "effect"
import { refusals } from "../../domain/call-order.ts"
import type { Target } from "../../domain/call-order.ts"
import { changedObjects, startedObjects } from "../../domain/touched.ts"
import type { Request } from "../ports/access.ts"
import type { CallDependencies, CallFailureShape } from "../ports/call.ts"
import type { Outcome, Started } from "../ports/history.ts"

const MAXIMUM_DONE = 100

export interface Recorded {
  readonly request: Request
  readonly target: Target
  /** The activity this one belongs to, when it got one of its own. */
  readonly outer?: string
}

const lineOf = ({ request, target, outer }: Recorded): Started => {
  const { area, caller, cause: { activity, root, subject } } = request
  return {
    area, activity, root, subject, target: request.target, effect: target.effect,
    objects: startedObjects(target, request.input),
    ...(outer === undefined ? {} : { outer }),
    ...(caller === undefined ? {} : { caller }),
  }
}

const outcomeOf = <Failure extends CallFailureShape>(
  { request, target }: Recorded,
  exit: Exit.Exit<Json, Failure>,
): Outcome => {
  if (Exit.isSuccess(exit)) {
    return target.kind === "capability"
      ? { code: "done", ...changedObjects(target, request.input, exit.value) }
      : { code: "done" }
  }
  if (Causes.hasInterrupts(exit.cause)) {
    return { code: "cancelled" }
  }
  const error = Option.getOrUndefined(Causes.findErrorOption(exit.cause))
  return { code: error?.code ?? "failed" }
}

// What was already changed stays; the caller is told, so that it does not repeat the operation.
const partly = <Failure extends CallFailureShape>(
  dependencies: CallDependencies<Failure>,
  exit: Exit.Exit<Json, Failure>,
  done: readonly Json[],
): Effect.Effect<Json, Failure> => {
  const error = Exit.isFailure(exit) ? Option.getOrUndefined(Causes.findErrorOption(exit.cause)) : undefined
  if (error === undefined || done.length === 0) {
    return exit
  }
  const cause = error.detail === undefined ? {} : { cause: error.detail }
  const detail = { done: done.slice(0, MAXIMUM_DONE), ...cause }
  return Effect.fail(dependencies.refused({ code: error.code, retry: "never", detail }))
}

/** Steps 6a and 8: "started" is stored before the work, "finished" follows however the work ends. */
export function recordCall<Failure extends CallFailureShape>(
  dependencies: CallDependencies<Failure>,
  recorded: Recorded,
  work: Effect.Effect<Json, Failure>,
): Effect.Effect<Json, Failure> {
  const { history, refused } = dependencies
  return Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const line = lineOf(recorded)
      yield* history.start(line).pipe(
        Effect.catchCause((cause) =>
          Causes.hasInterruptsOnly(cause) ? Effect.interrupt : Effect.fail(refused(refusals.history))),
      )
      const exit = yield* Effect.exit(restore(work))
      const { done } = yield* history.finish(line.activity, outcomeOf(recorded, exit))
      return yield* recorded.target.kind === "operation" ? partly(dependencies, exit, done) : exit
    }))
}
