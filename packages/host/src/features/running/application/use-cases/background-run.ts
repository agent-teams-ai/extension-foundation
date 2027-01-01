import { Cause as Causes, Clock, Effect, Exit, Option } from "effect"
import type { Background, CallFailure, Cause, Failures, Installation, RootLease, ScheduledRun, Subject } from "../ports/instance.ts"

const answerWait = "5 seconds"

export interface Job {
  readonly value: Installation
  readonly contribution: string
  readonly call: (cause: Cause, lifetime: RootLease) => Effect.Effect<unknown, CallFailure>
}
interface Deps {
  readonly background: Background
  readonly failures: Failures
}

// Asked before each run; no answer, an error or nobody means the run is skipped.
const subjectOf = (background: Background, value: Installation): Effect.Effect<Subject | undefined> =>
  Effect.tryPromise(() => background.rights.background(value.key.area, value.key.plugin, value.runsAs)).pipe(
    Effect.timeoutOption(answerWait),
    Effect.map((found) => Option.getOrUndefined(found) ?? void 0),
    Effect.catch(() => Effect.succeed(void 0)),
  )

const codeOf = (failures: Failures, exit: Exit.Exit<Option.Option<unknown>, CallFailure>): string => {
  if (Exit.isSuccess(exit)) {
    return Option.isSome(exit.value) ? "done" : "timeout"
  }
  if (Causes.hasInterrupts(exit.cause)) {
    return "cancelled"
  }
  const error = Causes.squash(exit.cause)
  return failures.isCall(error) ? error.code : "failed"
}

// The history has the start before the code runs; whatever ends the run is written after it.
const recorded = (deps: Deps, job: Job, cause: Cause) => {
  const { value, contribution, call } = job
  const { history } = deps.background
  const caller = { plugin: value.key.plugin, version: value.version, contribution }
  const { activity, subject, deadline } = cause
  const line = { area: value.key.area, activity, root: activity, subject, caller, target: contribution }
  const recordedCall = (lifetime: RootLease) => Effect.acquireUseRelease(
    history.start({ ...line, effect: "change", objects: [] }),
    () =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => call(cause, lifetime).pipe(Effect.timeoutOption(deadline - now))),
    (_, exit) => Effect.asVoid(history.finish(activity, { code: codeOf(deps.failures, exit) })),
  )
  return Effect.acquireUseRelease(
    deps.background.rootLifetime.open(value.key.area, cause.root),
    recordedCall,
    (lifetime) => Effect.sync(lifetime.release),
  )
}

/** The runs of one contribution on a schedule. */
export function backgroundRun(deps: Deps, job: Job): ScheduledRun["run"] {
  const { value, contribution } = job
  const { diagnostics } = deps.background
  let reported = false
  const report = (code: string, activity: string) =>
    diagnostics.record(value.key.area, { code, contribution, activity })
  return (activity, deadline) =>
    Effect.gen(function* () {
      const subject = yield* subjectOf(deps.background, value)
      if (subject === undefined) {
        if (!reported) {
          reported = true
          yield* report("no-subject", activity)
        }
        return
      }
      const cause = { activity, root: activity, depth: 0, subject, deadline }
      // Only a failure to store the start gets here: the failures of the call are in the history.
      yield* recorded(deps, job, cause).pipe(
        Effect.tap((result) => Effect.sync(() => {
          reported = reported && Option.isNone(result)
        })),
        Effect.catch((error) =>
          deps.failures.isCall(error) ? Effect.void : report("history-failed", activity),
        ),
      )
    })
}
