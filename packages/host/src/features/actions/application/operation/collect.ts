import type { EffectKind, Json } from "@extension-foundation/core"
import { Clock, Effect, Exit, Option } from "effect"
import type { ApplicationCollection } from "../../domain/application-collections.ts"
import type { Participant } from "../../domain/participants.ts"
import type { Activity } from "./context.ts"
import { invoke, permitted, report } from "./context.ts"
import type { Matches } from "./values.ts"

type Outcome = { readonly source: string; readonly status: "empty" | "denied" | "failed" | "invalid" | "timeout" | "unavailable" } |
  { readonly source: string; readonly status: "finding"; readonly value: Json }

export interface CollectionInput {
  readonly participants: readonly Participant[]; readonly input: Json; readonly matches: Matches
  readonly effects: ReadonlyMap<string, EffectKind>; readonly authorities: Map<string, () => boolean>
  readonly application: ApplicationCollection | undefined; readonly current: () => boolean; readonly order: readonly string[]
}
interface Work extends CollectionInput { readonly activity: Activity; readonly perRecipient: number }

/** Check the same captured participant after every asynchronous admission or invocation. */
const participantCurrent = (activity: Activity, participant: Participant, authority: () => boolean): boolean =>
  activity.current(participant) && authority() && activity.captured.get(participant.plugin)?.current() === true

const runParticipant = (work: Work, participant: Participant) => Effect.gen(function* () {
  const { activity, input, matches, effects, authorities, perRecipient } = work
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
  const execution = Effect.gen(function* () {
    const captured = activity.captured.get(participant.plugin)
    if (captured?.current() !== true) {return result("unavailable")}
    const authority = activity.access.authority?.({ area: activity.area, plugin: participant.plugin, root: activity.cause.root, contribution: participant.id,
      installationId: captured.installationId, subject: activity.cause.subject })
    if (authority === undefined || !authority()) {return result("denied")}
    authorities.set(participant.id, authority)
    const decision = yield* permitted(activity, participant, input, authority)
    if (!decision.allowed || !authority()) {return result(activity.current(participant) ? "denied" : "unavailable")}
    const response = yield* Effect.exit(invoke(activity, participant, { input: structuredClone(input), readOnly: true, authority }))
    if (Exit.hasInterrupts(response)) {return yield* Effect.interrupt}
    if (!participantCurrent(activity, participant, authority)) {return result("unavailable")}
    const stillAllowed = yield* permitted(activity, participant, input, authority)
    if (!stillAllowed.allowed) {return result(activity.current(participant) ? "denied" : "unavailable")}
    if (!participantCurrent(activity, participant, authority)) {return result("unavailable")}
    if (Exit.isFailure(response)) {return result("failed")}
    if (response.value === null) {return result("empty")}
    if (!matches(response.value)) {return result("invalid")}
    return { source: participant.id, status: "finding", value: structuredClone(response.value) } satisfies Outcome
  })
  const answer = yield* Effect.timeoutOption(execution, left)
  const outcome = Option.isNone(answer) ? result("timeout") : answer.value
  if (outcome.status !== "finding" && outcome.status !== "empty") {
    yield* report(activity, `collect-${outcome.status}`, { contribution: participant.id })
  }
  return outcome
})

const recheck = (work: Work, outcome: Outcome, index: number) => Effect.gen(function* () {
  const { activity, participants, authorities, perRecipient, input } = work
  const participant = participants.at(index)
  if (participant === undefined || !activity.current(participant) || (authorities.get(participant.id)?.() === false)) {return}
  if (activity.captured.get(participant.plugin)?.current() !== true) {return outcome.status === "unavailable" ? outcome : undefined}
  if (outcome.status === "finding" || outcome.status === "empty") {
    const remaining = Math.max(0, Math.min(perRecipient, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 50))
    const authority = authorities.get(participant.id)
    const checked = yield* Effect.timeoutOption(permitted(activity, participant, input, authority), remaining)
    if (!activity.current(participant) || authorities.get(participant.id)?.() !== true || activity.captured.get(participant.plugin)?.current() !== true) {return}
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
})

const plugins = (work: Work) => Effect.forEach(work.participants, participant => runParticipant(work, participant),
  { concurrency: work.application === undefined ? 8 : 7 }).pipe(
  Effect.flatMap(outcomes => Effect.forEach(outcomes, (outcome, index) => recheck(work, outcome, index), { concurrency: 8 })),
  Effect.map(outcomes => outcomes.filter((outcome): outcome is Outcome => outcome !== undefined && (work.authorities.get(outcome.source)?.() ?? true))),
)

const builtIn = (work: Work) => Effect.gen(function* () {
  const { activity, application, current, perRecipient, input, matches } = work
  if (application === undefined) {return}
  const source = application.builtIn.id
  const result = (status: Exclude<Outcome["status"], "finding">): Outcome => ({ source, status })
  if (!current()) {return result("unavailable")}
  const left = Math.min(perRecipient, activity.cause.deadline - (yield* Clock.currentTimeMillis) - 100)
  if (left <= 0) {return result("timeout")}
  const execution = Effect.tryPromise({
    try: (signal) => {
      const lease = activity.lifetime.retain()
      return Promise.resolve().then(() => {
        if (signal.aborted || !current()) {throw new Error("application-review-unavailable")}
        return application.builtIn.run(structuredClone(input), signal)
      }).finally(() => { lease.release() })
    },
    catch: () => new Error("application-review-failed"),
  })
  const answer = yield* Effect.timeoutOption(Effect.exit(execution), left)
  if (!current()) {return result("unavailable")}
  if (Option.isNone(answer)) {return result("timeout")}
  if (Exit.isFailure(answer.value)) {return result("failed")}
  if (answer.value.value === null) {return result("empty")}
  if (!matches(answer.value.value)) {return result("invalid")}
  return { source, status: "finding", value: structuredClone(answer.value.value) } satisfies Outcome
})

/** The plan establishes the order; each recipient is authorized before it sees the snapshot. */
export const collect = (activity: Activity, input: CollectionInput) => Effect.gen(function* () {
  const start = yield* Clock.currentTimeMillis
  const waves = Math.max(1, Math.ceil(input.participants.length / (input.application === undefined ? 8 : 7)))
  // Reserve the final permission checks without changing the outer deadline.
  const perRecipient = Math.max(0, Math.min(2_000, Math.floor((activity.cause.deadline - start - 200) / (2 * waves))))
  const work: Work = { ...input, activity, perRecipient }
  const [external, local] = yield* Effect.all([plugins(work), builtIn(work)], { concurrency: 2 })
  if (local !== undefined && local.status !== "finding" && local.status !== "empty") {yield* report(activity, `collect-${local.status}`, { contribution: local.source })}
  const found = [...external, ...(local === undefined ? [] : [local])]
  if (input.application === undefined) {return found}
  const positions = new Map(input.order.map((id, index) => [id, index]))
  return found.toSorted((a, b) => (positions.get(a.source) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.source) ?? Number.MAX_SAFE_INTEGER))
})
