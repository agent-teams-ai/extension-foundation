import { sameReviewedOperation } from "../records/reviewed-operation.ts"
import { Clock, Effect } from "effect"
import type { ReviewAccess } from "../records/review-access.ts"
import type { Item } from "../ports/permissions.ts"
import type { Failure } from "../ports/failures.ts"
import type { AcceptedSubmission } from "../ports/submission.ts"
import type { Installation, Subject } from "../ports/records.ts"
import type { VersionApplicationInput, VersionProgress } from "../ports/version-application.ts"
import type { AreaState } from "../records/area-state.ts"
import { versionFacts } from "../records/version-facts.ts"
import { versionDraft } from "../records/version-draft.ts"
import type { VersionChoice } from "../../domain/version-choice.ts"
import { note, refuse, requireManage } from "../records/guard.ts"
import { installAdmission } from "./admit-install.ts"
import { reserveOriginal } from "./reserve-original.ts"
import { planVersion } from "./plan-version.ts"
import { readOperation } from "./read-operation.ts"
import { publishVersion } from "./publish-version.ts"
import type { Submitting } from "./submit-install.ts"

export interface VersionExecution {
  readonly mode: (current: Installation) => "live" | "inactive" | undefined
  readonly apply: (input: VersionApplicationInput) => Effect.Effect<VersionProgress>
  readonly hostOpen: Effect.Effect<void, Failure | Error>
  readonly isCurrent: () => boolean
  readonly afterInactive: (selected: { readonly installationId: string; readonly generationId: string; readonly headRevision: string; readonly enabled: boolean }, plugin: string) => Effect.Effect<void, unknown>
}

/** Only the original supervised writer executes this route; replays read its original outcome. */
export function submitVersionChange<P, R, E, Permission extends Item>(deps: Submitting<P, R, E, Permission>, state: AreaState,
  input: { readonly preview: string; readonly by: Subject; readonly access: ReviewAccess; readonly accepted: AcceptedSubmission; readonly execution: VersionExecution; readonly decision: VersionChoice }) {
  return Effect.gen(function* () {
    const { execution, decision } = input
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const review = state.reviews.inspect(input.preview, { area: state.area, by: input.by,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, yield* Clock.currentTimeMillis)
    if (!review.ok) {return yield* refuse(deps, review.code)}
    if (review.change.action !== decision.action) {return yield* refuse(deps, "review-mismatch")}
    const facts = versionFacts(review.change.facts)
    if (facts === undefined) {return yield* refuse(deps, "invalid-review")}
    const key = { area: state.area, plugin: review.change.plugin }
    const status = () => readOperation({ ...deps, operations: { outcome: deps.selection.outcome, execution: deps.operationExecution } }, state.area,
      { plugin: key.plugin, operation: review.operation, by: input.by }).pipe(Effect.map(observed => observed.receipt.kind === "authority-unavailable" && input.accepted.known()
        ? { operation: review.operation, receipt: { kind: "accepted" as const, action: decision.action } } : observed))
    const known = yield* deps.selection.outcome(key, review.operation)
    if (known !== undefined) {
      if (!sameReviewedOperation(known, { action: decision.action, choice: decision.choice, installationId: facts.installationId,
        basis: facts.basis, generationId: facts.generationId, digest: facts.digest })) {return yield* refuse(deps, "review-mismatch")}
      input.accepted.record(known)
      return yield* status()
    }
    const checked = yield* planVersion(deps, state, { facts, plugin: key.plugin, phase: "before-reserve", decision })
    const mode = execution.mode(checked.current)
    if (mode === undefined) {return yield* refuse(deps, "plugin-busy")}
    const current = checked.current
    yield* note(deps, { ...key, by: input.by, what: decision.action === "update" ? "update" : `rollback ${decision.choice}`, objects: [] })
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    const at = yield* Clock.currentTimeMillis
    const claimed = state.reviews.claim(input.preview, { source: { ...key, by: input.by,
      ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, ...decision, facts: review.change.facts }, at)
    if (!claimed.ok) {return yield* refuse(deps, claimed.code)}
    if (claimed.replayed) {return yield* status()}
    const draft = versionDraft(checked.slot, current, checked.preview.manifest, { operation: review.operation, by: input.by, at, facts,
      decision, data: checked.data, preparation: checked.preparation })
    let currentContext = checked.currentContext
    const admission = { key, draft, access: input.access, reviewDeadline: review.expiresAt, hostOpen: execution.hostOpen, current: () => currentContext() }
    const reserved = yield* reserveOriginal(deps.selection, state.recovery, { slot: checked.slot, draft, submission: input.accepted, unavailable: deps.failures.refused("plugin-busy") }, installAdmission(deps, admission, true))
    const accepted = reserved.pending ?? reserved.receipts.find(one => one.binding.operation === review.operation)
    if (accepted === undefined) {return yield* refuse(deps, "revision-changed")}
    input.accepted.record(accepted)
    if ("status" in accepted) {return yield* status()}
    yield* publishVersion(state, execution, { reservation: reserved, current, targetManifest: checked.preview.manifest,
      preparation: checked.preparation,
      ...(decision.action === "update" ? { source: { source: facts.source, digest: facts.digest } } : {}), deadline: at + 60_000, mode, hostOpen: execution.hostOpen,
      isCurrent: execution.isCurrent, admit: installAdmission(deps, admission, false),
      recheck: () => planVersion(deps, state, { facts, plugin: key.plugin, phase: "accepted", decision }).pipe(Effect.tap(next => Effect.sync(() => { currentContext = next.currentContext })), Effect.asVoid) })
    return yield* status()
  })
}
