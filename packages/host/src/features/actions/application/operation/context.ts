import type { Json } from "@extension-foundation/core"
import { Cause as Failure, Effect, Exit } from "effect"
import type { RootLease } from "../ports/lifetime.ts"
import type { Participant } from "../../domain/participants.ts"
import type { Access, AccessRequest, Decision, Retry } from "../ports/access.ts"
import type { Diagnostics } from "../ports/diagnostics.ts"
import type { CallFailure, Failures } from "../ports/failures.ts"
import type { CapturedInvocation, Cause, Invocation, Running } from "../ports/running.ts"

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
  readonly lifetime: RootLease
  readonly captured: Map<string, CapturedInvocation | undefined>
  readonly current: (participant: Participant) => boolean
  readonly busy: Set<string>
}

export const activityOf = (neighbours: Neighbours, area: string, options: {
  readonly cause: Cause; readonly lifetime: RootLease; readonly current?: (participant: Participant) => boolean
}): Activity => ({
  ...neighbours, area, cause: options.cause, lifetime: options.lifetime,
  current: options.current ?? (() => true), captured: new Map(), busy: new Set(),
})

/** Capture all potential code owners before the first asynchronous decision in the chain. */
export const captureParticipants = (activity: Activity, participants: readonly Participant[]): void => {
  for (const { plugin } of participants) {
    if (!activity.captured.has(plugin)) {
      activity.captured.set(plugin, activity.running.capture({ area: activity.area, plugin }, { deadline: activity.cause.deadline, lifetime: activity.lifetime }))
    }
  }
}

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
  authority?: () => boolean,
): Effect.Effect<Decision> =>
  Effect.suspend(() => activity.access.decide({ area: activity.area, cause: activity.cause, ...request }, authority)).pipe(
    Effect.catchCause((failure) =>
      Failure.hasInterruptsOnly(failure)
        ? Effect.interrupt
        : Effect.succeed<Decision>({ allowed: false, retry: "never", reason: "port" })),
  )

export const permitted = (activity: Activity, participant: Participant, input: Json, authority?: () => boolean): Effect.Effect<Decision> =>
  Effect.suspend(() => {
    const stale: Decision = { allowed: false, retry: "never", reason: "plan" }
    if (!activity.current(participant)) {return Effect.succeed(stale)}
    const { plugin, version, id: contribution, target } = participant
    const captured = activity.captured.get(plugin)
    if (captured === undefined) {return Effect.succeed(stale)}
    return decide(activity, { target, input, installationId: captured.installationId, takesPart: true, caller: { plugin, version, contribution } }, authority).pipe(
      Effect.map((decision) => activity.current(participant) ? decision : stale),
    )
  })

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
    if (!activity.current(participant) || invocation.authority?.() === false) {
      return Effect.fail(activity.failures.call("unavailable", "later"))
    }
    const captured = activity.captured.get(participant.plugin)
    if (captured === undefined) {return Effect.fail(activity.failures.call("unavailable", "later"))}
    activity.busy.add(participant.id)
    return Effect.onExit(captured(participant.id, invocation, {
      cause: activity.cause, lifetime: activity.lifetime, admitted: () => activity.current(participant) && (invocation.authority?.() ?? true),
    }), (exit) =>
      Effect.sync(() => {
        if (!Exit.hasInterrupts(exit)) {
          activity.busy.delete(participant.id)
        }
      }),
    )
  })

/** Releases unused native captures; invoked work keeps its own LMU lifetime until actual settlement. */
export const releaseCaptured = (activity: Activity) => Effect.forEach([...activity.captured.values()], (captured) => captured?.release ?? Effect.void, { discard: true })
