import type { EffectKind, Json } from "@extension-foundation/core"
import { Clock, Effect, Exit, Option } from "effect"
import type { ApplicationCollection } from "../../contracts/application-collections.ts"
import type { Participant } from "../../domain/participants.ts"
import type { Activity } from "./context.ts"
import { invoke, permitted, report } from "./context.ts"
import type { Matches } from "./values.ts"

type Outcome = { readonly source: string; readonly status: "empty" | "denied" | "failed" | "invalid" | "timeout" | "unavailable" } |
  { readonly source: string; readonly status: "finding"; readonly value: Json }

/** The plan establishes the order; each recipient is authorized before it sees the snapshot. */
export const collect = (activity: Activity, participants: readonly Participant[], input: Json, matches: Matches, effects: ReadonlyMap<string, EffectKind>, authorities: Map<string, () => boolean>, application?: ApplicationCollection, current: () => boolean = () => true, order: readonly string[] = []) =>
  Effect.gen(function* () {
    const start = yield* Clock.currentTimeMillis
    const waves = Math.max(1, Math.ceil(participants.length / (application === undefined ? 8 : 7)))
    // Reserve an equal, bounded share for the final permission checks, even when
    // every execution wave reaches its timeout. The outer deadline is unchanged.
    const perRecipient = Math.max(0, Math.min(2_000, Math.floor((activity.cause.deadline - start - 200) / (2 * waves))))
    const plugins = Effect.forEach(participants, (participant) => Effect.gen(function* () {
    const result = (status: Exclude<Outcome["status"], "finding">): Outcome => ({ source: participant.id, status })
    if (effects.get(participant.id) !== "read") {
      yield* report(activity, "collect-denied", { contribution: participant.id })
      return result("denied")
    }
    const left = Math.min(perRecipient, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 100)
    if (left <= 0) {
      yield* report(activity, "collect-timeout", { contribution: participant.id })
      return result("timeout")
    }
    const work = Effect.gen(function* () {
      const captured = activity.captured.get(participant.plugin)
      if (captured?.current() !== true) {return result("unavailable")}
      const authority = activity.access.authority?.(activity.area, participant.plugin, activity.cause.root, participant.id,
        captured.installationId, activity.cause.subject)
      if (authority === undefined || !authority()) {return result("denied")}
      authorities.set(participant.id, authority)
      const decision = yield* permitted(activity, participant, input, authority)
      if (!decision.allowed || !authority()) {return result(activity.current(participant) ? "denied" : "unavailable")}
      const response = yield* Effect.exit(invoke(activity, participant, { input: structuredClone(input), readOnly: true, authority }))
      if (Exit.hasInterrupts(response)) {return yield* Effect.interrupt}
      if (!activity.current(participant) || !authority() || activity.captured.get(participant.plugin)?.current() !== true) {return result("unavailable")}
      const stillAllowed = yield* permitted(activity, participant, input, authority)
      if (!stillAllowed.allowed) {return result(activity.current(participant) ? "denied" : "unavailable")}
      if (!activity.current(participant) || !authority() || activity.captured.get(participant.plugin)?.current() !== true) {return result("unavailable")}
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
  }), { concurrency: application === undefined ? 8 : 7 }).pipe(Effect.flatMap((outcomes) => Effect.forEach(outcomes, (outcome, index) => Effect.gen(function* () {
    const participant = participants[index]
    if (participant === undefined || !activity.current(participant) || (authorities.get(participant.id)?.() === false)) {return undefined}
    if (activity.captured.get(participant.plugin)?.current() !== true) {return outcome.status === "unavailable" ? outcome : undefined}
    // A sibling may have delayed completion after this answer arrived. Recheck at publication.
    if (outcome.status === "finding" || outcome.status === "empty") {
      const remaining = Math.max(0, Math.min(perRecipient, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 50))
      const authority = authorities.get(participant.id)
      const checked = yield* Effect.timeoutOption(permitted(activity, participant, input, authority), remaining)
      if (!activity.current(participant) || authorities.get(participant.id)?.() !== true || activity.captured.get(participant.plugin)?.current() !== true) {return undefined}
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
  }), { concurrency: 8 })), Effect.map((outcomes) => outcomes.filter((outcome): outcome is Outcome => outcome !== undefined && (authorities.get(outcome.source)?.() ?? true))))
    const builtIn = Effect.gen(function* () {
      if (application === undefined) return undefined
      const source = application.builtIn.id
      const result = (status: Exclude<Outcome["status"], "finding">): Outcome => ({ source, status })
      if (!current()) return result("unavailable")
      const left = Math.min(perRecipient, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 100)
      if (left <= 0) return result("timeout")
      const work = Effect.tryPromise({
        try: (signal) => {
          const lease = activity.lifetime.retain()
          return Promise.resolve().then(() => {
            if (signal.aborted || !current()) throw new Error("application-review-unavailable")
            return application.builtIn.run(structuredClone(input), signal)
          }).finally(() => lease.release())
        },
        catch: () => new Error("application-review-failed"),
      })
      const answer = yield* Effect.timeoutOption(Effect.exit(work), left)
      if (!current()) return result("unavailable")
      if (Option.isNone(answer)) return result("timeout")
      if (Exit.isFailure(answer.value)) return result("failed")
      if (answer.value.value === null) return result("empty")
      if (!matches(answer.value.value)) return result("invalid")
      return { source, status: "finding", value: structuredClone(answer.value.value) } satisfies Outcome
    })
    const [external, local] = yield* Effect.all([plugins, builtIn], { concurrency: 2 })
    if (local !== undefined && local.status !== "finding" && local.status !== "empty") yield* report(activity, `collect-${local.status}`, { contribution: local.source })
    const found = [...external, ...(local === undefined ? [] : [local])]
    if (application === undefined) return found
    const positions = new Map(order.map((id, index) => [id, index]))
    return found.toSorted((a, b) => (positions.get(a.source) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.source) ?? Number.MAX_SAFE_INTEGER))
  })
