import { sameReviewedOperation } from "../records/reviewed-operation.ts"
import type { Operations } from "../ports/operations.ts"
import type { AcceptedSubmission } from "../ports/submission.ts"
import type { Failure } from "../ports/failures.ts"
import type { ReviewAccess } from "../records/review-access.ts"
import { performInstall } from "./perform-install.ts"
import { Clock, Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { Files, Subject, TechnicalSelection } from "../ports/records.ts"
import type { StateSets } from "../ports/updates.ts"
import type { AreaState } from "../records/area-state.ts"
import { refuse, requireManage, note } from "../records/guard.ts"
import { installFacts } from "../records/install-facts.ts"
import type { Settling } from "./settle.ts"
import type { Reviewing } from "./review-install.ts"
import { readOperation } from "./read-operation.ts"
import type { FinishingReuse } from "./finish-reuse.ts"
import type { ReuseSettings } from "../ports/reuse.ts"
import type { VersionPreparation } from "../ports/version-application.ts"
import { installationChoice } from "../records/reuse.ts"
import { planInstall } from "./plan-install.ts"

export type Submitting<Ports, Relations, Entry, Permission extends Item> = Reviewing<Permission> & Settling<Ports, Relations, Entry> & {
  readonly operationExecution: Operations["execution"]; readonly files: Files; readonly stateSets: StateSets; readonly technicalSelection: TechnicalSelection
  readonly archive: Reviewing<Permission>["archive"] & FinishingReuse["archive"]
  readonly permissions: Reviewing<Permission>["permissions"] & { readonly settings: ReuseSettings }
  readonly versionPreparation: Reviewing<Permission>["versionPreparation"] & {
    readonly prepare: (input: Extract<VersionPreparation, { readonly kind: "fresh" | "migrate" | "take-back" }>) => Effect.Effect<{ readonly status: string; readonly set: string; readonly digest: string }, unknown>
  }
}

/** One canonical S7 attempt owns first installation, including a lost acknowledgement. */
export function submitInstall<Ports, Relations, Entry, Permission extends Item>(deps: Submitting<Ports, Relations, Entry, Permission>, state: AreaState,
  input: { readonly preview: string; readonly by: Subject; readonly choice: "fresh" | "reuse" | "delete"; readonly accepted: AcceptedSubmission; readonly access: ReviewAccess; readonly hostOpen: Effect.Effect<void, Failure | Error>; readonly adopt: () => Effect.Effect<unknown, Failure | Error> }) {
  return Effect.gen(function* () {
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const now = yield* Clock.currentTimeMillis
    const review = state.reviews.inspect(input.preview, { area: state.area, by: input.by, ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, now)
    if (!review.ok) {return yield* refuse(deps, review.code)}
    if (review.change.action !== "install") {return yield* refuse(deps, review.change.action === "update" ? "already-installed" : "review-mismatch")}
    const facts = installFacts(review.change.facts)
    if (facts === undefined) {return yield* refuse(deps, "invalid-review")}
    const bindingChoice = installationChoice(review.change.facts, input.choice)
    if (bindingChoice === undefined) {return yield* refuse(deps, "review-mismatch")}
    const key = { area: state.area, plugin: review.change.plugin }
    const status = () => readOperation({ ...deps, operations: { outcome: deps.selection.outcome, execution: deps.operationExecution } }, state.area,
      { plugin: key.plugin, operation: review.operation, by: input.by }).pipe(Effect.map((observed) =>
        observed.receipt.kind === "authority-unavailable" && input.accepted.known()
          ? { operation: review.operation, receipt: { kind: "accepted" as const, action: "install" as const } } : observed))
    const known = yield* deps.selection.outcome(key, review.operation)
    if (known !== undefined) {
      if (!sameReviewedOperation(known, { action: "install", choice: bindingChoice, installationId: facts.installationId,
        basis: facts.basis, generationId: facts.generationId, digest: facts.digest })) {return yield* refuse(deps, "review-mismatch")}
      input.accepted.record(known)
      return yield* status()
    }
    const { preview, slot, archive, currentContext } = yield* planInstall(deps, state, { facts, plugin: key.plugin, reviewed: review.change.facts })
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    yield* note(deps, { ...key, by: input.by, what: "install", objects: [] })
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    const claimed = state.reviews.claim(input.preview, { source: { ...key, by: input.by, ...(input.access.connection === undefined ? {} : { connection: input.access.connection }) }, action: "install",
      choice: input.choice, facts: review.change.facts }, yield* Clock.currentTimeMillis)
    if (!claimed.ok) {return yield* refuse(deps, claimed.code)}
    if (claimed.replayed) {return yield* status()}
    const publication = performInstall(deps, state, { ...input, bindingChoice, data: archive === undefined ? { kind: "fresh" } : { kind: "reuse", archive },
      current: currentContext, operation: review.operation, facts, slot, preview, reviewDeadline: review.expiresAt })
    yield* publication.pipe(Effect.catch((failure) => {
      const accepted = input.accepted.known()
      let uncertain = false
      if (!accepted && "_tag" in failure) {
        const { _tag: tag } = failure
        uncertain = tag === "StorageFailed"
      }
      return !accepted && !uncertain ? Effect.fail(failure) : deps.neighbours.diagnostics.record(state.area, {
      code: "installation-publication-pending", activity: review.operation, detail: { plugin: key.plugin },
    }).pipe(Effect.catchCause(() => Effect.logWarning("installation-publication-pending")))
    }))
    return yield* status()
  })
}
