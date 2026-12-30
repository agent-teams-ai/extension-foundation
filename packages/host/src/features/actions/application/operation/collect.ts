import type { Json } from "@extension-foundation/core"
import { Clock, Effect, Exit, Option } from "effect"
import type { Participant } from "../../domain/participants.ts"
import type { Activity } from "./context.ts"
import { invoke, permitted, report } from "./context.ts"
import type { Matches } from "./values.ts"

type Outcome = { readonly source: string; readonly status: "empty" | "denied" | "failed" | "invalid" | "timeout" | "unavailable" } |
  { readonly source: string; readonly status: "finding"; readonly value: Json }

/** The plan establishes the order; each recipient is authorized before it sees the snapshot. */
export const collect = (activity: Activity, participants: readonly Participant[], input: Json, matches: Matches) =>
  Effect.forEach(participants, (participant) => Effect.gen(function* () {
    const result = (status: Exclude<Outcome["status"], "finding">): Outcome => ({ source: participant.id, status })
    const left = Math.min(2_000, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 50)
    if (left <= 0) {
      yield* report(activity, "collect-timeout", { contribution: participant.id })
      return result("timeout")
    }
    const work = Effect.gen(function* () {
      if (activity.captured.get(participant.plugin)?.current() !== true) {return result("unavailable")}
      const decision = yield* permitted(activity, participant, input)
      if (!decision.allowed) {return result(activity.current(participant) ? "denied" : "unavailable")}
      const response = yield* Effect.exit(invoke(activity, participant, { input: structuredClone(input), readOnly: true }))
      if (Exit.hasInterrupts(response)) {return yield* Effect.interrupt}
      if (!activity.current(participant) || activity.captured.get(participant.plugin)?.current() !== true) {return result("unavailable")}
      const stillAllowed = yield* permitted(activity, participant, input)
      if (!stillAllowed.allowed) {return result(activity.current(participant) ? "denied" : "unavailable")}
      if (!activity.current(participant) || activity.captured.get(participant.plugin)?.current() !== true) {return result("unavailable")}
      if (Exit.isFailure(response)) {return result("failed")}
      if (response.value === null) {return result("empty")}
      if (!matches(response.value)) {return result("invalid")}
      return { source: participant.id, status: "finding", value: structuredClone(response.value) } satisfies Outcome
    })
    const answer = yield* Effect.timeoutOption(work, left)
    const outcome = Option.isNone(answer) ? result("timeout") : answer.value
    if (outcome.status !== "finding" && outcome.status !== "empty") {
      yield* report(activity, `collect-${outcome.status}`, { contribution: participant.id })
    }
    return outcome
  }), { concurrency: 8 }).pipe(Effect.flatMap((outcomes) => Effect.forEach(outcomes, (outcome, index) => Effect.gen(function* () {
    const participant = participants[index]
    if (participant === undefined || !activity.current(participant)) {return undefined}
    if (activity.captured.get(participant.plugin)?.current() !== true) {return outcome.status === "unavailable" ? outcome : undefined}
    // A sibling may have delayed completion after this answer arrived. Recheck at publication.
    if (outcome.status === "finding" || outcome.status === "empty") {
      const remaining = Math.max(0, Math.min(2_000, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 50))
      const checked = yield* Effect.timeoutOption(permitted(activity, participant, input), remaining)
      if (!activity.current(participant) || activity.captured.get(participant.plugin)?.current() !== true) {return undefined}
      if (Option.isNone(checked)) {
        yield* report(activity, "collect-timeout", { contribution: participant.id })
        return { source: participant.id, status: "timeout" } satisfies Outcome
      }
      if (!checked.value.allowed) {
        yield* report(activity, "collect-denied", { contribution: participant.id })
        return { source: participant.id, status: "denied" } satisfies Outcome
      }
    }
    return outcome
  }), { concurrency: 8 })), Effect.map((outcomes) => outcomes.filter((outcome) => outcome !== undefined)))
