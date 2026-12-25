import type { Json } from "@extension-foundation/core"
import { Effect, Exit } from "effect"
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

export const decide = (activity: Activity, request: { readonly target: string; readonly input: Json; readonly caller?: string }) =>
  activity.access.decide({ area: activity.area, cause: activity.cause, ...request })

export const permitted = (activity: Activity, participant: Participant, input: Json): Effect.Effect<boolean> =>
  Effect.map(
    decide(activity, { target: participant.id, input, caller: participant.plugin }),
    (decision) => decision === "allowed",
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
