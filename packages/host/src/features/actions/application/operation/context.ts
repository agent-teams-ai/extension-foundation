import type { Json } from "@extension-foundation/core"
import { Cause as Failure, Effect, Exit } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { Access } from "../ports/access.ts"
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
export const allowed = (
  activity: Activity,
  request: { readonly target: string; readonly input: Json; readonly caller?: string },
): Effect.Effect<boolean> =>
  Effect.suspend(() => activity.access.decide({ area: activity.area, cause: activity.cause, ...request })).pipe(
    Effect.map((decision) => decision === "allowed"),
    Effect.catchCause((failure) => (Failure.hasInterruptsOnly(failure) ? Effect.interrupt : Effect.succeed(false))),
  )

export const permitted = (activity: Activity, participant: Participant, input: Json): Effect.Effect<boolean> =>
  allowed(activity, { target: participant.id, input, caller: participant.plugin })

// A participant without a grant for this input does not run: at the start and after a change of the input.
export const stillAdmitted = (activity: Activity, participants: readonly Participant[], input: Json) =>
  Effect.filter(participants, (participant) =>
    Effect.tap(permitted(activity, participant, input), (granted) =>
      granted ? Effect.void : report(activity, "participant-denied", { contribution: participant.id }),
    ),
  )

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
