import type { Json } from "@extension-foundation/core"
import { Cause as Failure, Effect, Exit } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { Access, AccessRequest, Decision, Retry } from "../ports/access.ts"
import type { Diagnostics } from "../ports/diagnostics.ts"
import type { CallFailure, Failures } from "../ports/failures.ts"
import type { Cause, Invocation, Running } from "../ports/running.ts"

export interface Neighbours {
  readonly running: Running
  readonly access: Access
  readonly diagnostics: Diagnostics
  readonly failures: Failures
}

/** One operation or delivery: where it runs, why, and who runs at the moment. */
export interface Activity extends Neighbours {
  readonly area: string
  readonly cause: Cause
  readonly busy: Set<string>
}

export const activityOf = (neighbours: Neighbours, area: string, cause: Cause): Activity => ({
  ...neighbours,
  area,
  cause,
  busy: new Set(),
})

export const report = (
  activity: Activity,
  code: string,
  extra: { readonly contribution?: string; readonly detail?: Json } = {},
): Effect.Effect<void> =>
  activity.diagnostics.record(activity.area, { code, activity: activity.cause.activity, ...extra })

/** A decision that fails is a refusal. */
export const decide = (
  activity: Activity,
  request: Omit<AccessRequest, "area" | "cause">,
): Effect.Effect<Decision> =>
  Effect.suspend(() => activity.access.decide({ area: activity.area, cause: activity.cause, ...request })).pipe(
    Effect.catchCause((failure) =>
      Failure.hasInterruptsOnly(failure)
        ? Effect.interrupt
        : Effect.succeed<Decision>({ allowed: false, retry: "never", reason: "port" })),
  )

export const permitted = (activity: Activity, participant: Participant, input: Json): Effect.Effect<Decision> => {
  const { plugin, version, id: contribution, target } = participant
  return decide(activity, { target, input, takesPart: true, caller: { plugin, version, contribution } })
}

/** A participant without a grant for this input does not run; `refused` is the answer to the first such one. */
export const admit = (activity: Activity, participants: readonly Participant[], input: Json) =>
  Effect.gen(function* () {
    const granted: Participant[] = []
    let refused: Retry | undefined
    for (const participant of participants) {
      const decision = yield* permitted(activity, participant, input)
      if (decision.allowed) {
        granted.push(participant)
      } else {
        refused ??= decision.retry
        yield* report(activity, "participant-denied", { contribution: participant.id })
      }
    }
    return { granted, refused: refused ?? ("never" as const) }
  })

export const stillAdmitted = (activity: Activity, participants: readonly Participant[], input: Json) =>
  Effect.map(admit(activity, participants, input), ({ granted }) => granted)

/** A contribution stays in `busy` when it is interrupted, so that a timeout can name it. */
export const invoke = (
  activity: Activity,
  participant: Participant,
  invocation: Invocation,
): Effect.Effect<unknown, CallFailure> =>
  Effect.suspend(() => {
    activity.busy.add(participant.id)
    const key = { area: activity.area, plugin: participant.plugin }
    return Effect.onExit(activity.running.invoke(key, participant.id, invocation, activity.cause), (exit) =>
      Effect.sync(() => {
        if (!Exit.hasInterrupts(exit)) {
          activity.busy.delete(participant.id)
        }
      }),
    )
  })
