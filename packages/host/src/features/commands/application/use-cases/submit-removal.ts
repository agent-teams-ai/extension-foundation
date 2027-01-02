import { sameReviewedOperation } from "../records/reviewed-operation.ts"
import { Clock, Effect } from "effect"
import type { ReviewAccess } from "../records/review-access.ts"
import type { Operations } from "../ports/operations.ts"
import type { Admission, Installation, Subject } from "../ports/records.ts"
import type { RemovalIntent, RemovalProgress } from "../ports/retention.ts"
import type { Failure } from "../ports/failures.ts"
import type { AcceptedSubmission } from "../ports/submission.ts"
import type { AreaState } from "../records/area-state.ts"
import { removalArchive, removalBindingChoice, removalFacts } from "../records/removal-facts.ts"
import { installationDecision, reviewBytes } from "../records/version-decision.ts"
import { note, refuse, requireManage } from "../records/guard.ts"
import type { RemovalReviewing } from "./removal-preview.ts"
import { removalPreview } from "./removal-preview.ts"
import { reserveOriginal } from "./reserve-original.ts"
import { installAdmission } from "./admit-install.ts"
import { readOperation } from "./read-operation.ts"
import { publishRemoval } from "./publish-removal.ts"
import { removalDraft } from "../records/removal-draft.ts"

const sameRemovalPreview = (plan: Effect.Success<ReturnType<typeof removalPreview>>,
  facts: NonNullable<ReturnType<typeof removalFacts>>, current: () => boolean): boolean =>
  current() && plan.slot.condition === facts.condition && plan.slot.basis === facts.basis && plan.slot.pending === undefined &&
  installationDecision(plan.current) === facts.current && reviewBytes(plan.archive ?? null) === facts.archive && reviewBytes(plan.display) === facts.display

export interface RemovalExecution {
  readonly hostOpen: Effect.Effect<void, Failure | Error>
  /** Pins native retirement synchronously, before asynchronous preparation. */
  readonly finish: (current: Installation, intent: RemovalIntent, admit: Admission<unknown, never>, context: () => boolean) => Effect.Effect<RemovalProgress, unknown>
}
export function submitRemoval(deps: RemovalReviewing & { readonly operationExecution: Operations["execution"] }, state: AreaState,
  input: { readonly preview: string; readonly choice: "keep" | "delete"; readonly by: Subject; readonly access: ReviewAccess;
    readonly accepted: AcceptedSubmission; readonly execution: RemovalExecution }) {
  return Effect.gen(function* () {
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const review = state.reviews.inspect(input.preview, { area: state.area, by: input.by,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, yield* Clock.currentTimeMillis)
    if (!review.ok) {return yield* refuse(deps, review.code)}
    const facts = removalFacts(review.change.facts), choice = removalBindingChoice(review.change.facts, input.choice)
    if (review.change.action !== "remove" || facts === undefined || choice === undefined) {return yield* refuse(deps, "invalid-review")}
    const key = { area: state.area, plugin: review.change.plugin }
    const status = () => readOperation({ ...deps, operations: { outcome: deps.selection.outcome, execution: deps.operationExecution } }, state.area,
      { plugin: key.plugin, operation: review.operation, by: input.by }).pipe(Effect.map(value => value.receipt.kind === "authority-unavailable" && input.accepted.known()
        ? { operation: review.operation, receipt: { kind: "accepted" as const, action: "remove" as const } } : value))
    const known = yield* deps.selection.outcome(key, review.operation)
    if (known !== undefined) {
      if (!sameReviewedOperation(known, { action: "remove", choice: choice, installationId: facts.installationId,
        basis: facts.basis, generationId: facts.generationId })) {return yield* refuse(deps, "review-mismatch")}
      input.accepted.record(known)
      return yield* status()
    }
    const active = state.active, choices = reviewBytes(state.choices)
    const currentContext = () => state.active === active && reviewBytes(state.choices) === choices
    const plan = yield* removalPreview(deps, state.area, key.plugin)
    if (!sameRemovalPreview(plan, facts, currentContext)) {return yield* refuse(deps, "revision-changed")}
    yield* note(deps, { ...key, by: input.by, what: `remove ${input.choice}`, objects: [] })
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    const claim = state.reviews.claim(input.preview, { source: { ...key, by: input.by, ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) },
      action: "remove", choice: input.choice, facts: review.change.facts }, yield* Clock.currentTimeMillis)
    if (!claim.ok) {return yield* refuse(deps, claim.code)}
    if (claim.replayed) {return yield* status()}
    const current = plan.current, archive = removalArchive(current, facts.removedAt, input.choice, plan.archive)
    const draft = removalDraft(plan.slot, current, { operation: review.operation, by: input.by, choice, generationId: facts.generationId, archive })
    const admission = { key, draft, current: currentContext, access: input.access, reviewDeadline: review.expiresAt, hostOpen: input.execution.hostOpen }
    const reserved = yield* reserveOriginal(deps.selection, state.recovery, { slot: plan.slot, draft, submission: input.accepted, unavailable: deps.failures.refused("plugin-busy") }, installAdmission(deps, admission, true))
    const accepted = reserved.pending ?? reserved.receipts.find(one => one.binding.operation === review.operation)
    if (accepted === undefined) {return yield* refuse(deps, "revision-changed")}
    input.accepted.record(accepted)
    if ("status" in accepted) {return yield* status()}
    yield* publishRemoval(state, input.execution, { current, intent: { slot: reserved, archive, mode: input.choice, choice },
      admit: installAdmission(deps, admission, false), context: currentContext })
    return yield* status()
  })
}
