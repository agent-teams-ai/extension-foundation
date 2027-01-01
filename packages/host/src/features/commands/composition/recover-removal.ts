import { Effect } from "effect"
import type { InstallationSlot, PendingDraft } from "../application/ports/records.ts"
import type { RetentionDebt } from "../application/ports/retention.ts"
import { removalArchive } from "../application/records/removal-facts.ts"
import { removalChoice } from "../application/records/retention.ts"
import { installAdmission } from "../application/use-cases/admit-install.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { Gate } from "./gate.ts"
import type { Wired } from "./wiring.ts"
import { captureRemoval } from "./finish-retirement.ts"
import { captureReviewAccess } from "../application/records/review-access.ts"

interface RemovalPolicy { readonly mode: "keep" | "delete"; readonly removedAt: number; readonly expiresAt?: number }
const removalPolicy = (policy: unknown): RemovalPolicy | undefined => {
  if (typeof policy !== "object" || policy === null || !("mode" in policy) || (policy.mode !== "keep" && policy.mode !== "delete") ||
    !("removedAt" in policy) || typeof policy.removedAt !== "number" || !Number.isSafeInteger(policy.removedAt) || policy.removedAt < 0 ||
    ("expiresAt" in policy && (typeof policy.expiresAt !== "number" || !Number.isSafeInteger(policy.expiresAt)))) {return}
  return { mode: policy.mode, removedAt: policy.removedAt,
    ...("expiresAt" in policy && typeof policy.expiresAt === "number" ? { expiresAt: policy.expiresAt } : {}) }
}

/** Called only after previous-writer exclusion or exact same-Host settlement proof and conditional resume. */
export function recoverRemoval(wired: Wired, state: AreaState, gate: Gate, slot: InstallationSlot) {
  return Effect.gen(function* () {
    const pending = slot.pending, current = slot.installation
    if (pending === undefined || current === undefined || pending.binding.action !== "remove" || pending.target === undefined) {
      return yield* Effect.fail(wired.failures.revision(slot.key.plugin))
    }
    const finish = captureRemoval(wired, state, gate, current)
    const access = captureReviewAccess(undefined, gate.current)
    const policy: unknown = yield* Effect.try({ try: (): unknown => { const decoded: unknown = JSON.parse(pending.binding.choice); return decoded }, catch: wired.failures.storage })
    const parsed = removalPolicy(policy)
    if (parsed === undefined) {return yield* Effect.fail(wired.failures.revision(slot.key.plugin))}
    const { mode, expiresAt } = parsed
    if (removalChoice({ removedAt: parsed.removedAt, ...(expiresAt === undefined ? {} : { expiresAt }) }, mode) !== pending.binding.choice ||
      pending.target.at !== parsed.removedAt) {return yield* Effect.fail(wired.failures.revision(slot.key.plugin))}
    const existing = yield* wired.archive.get(slot.key)
    const expected = { ...removalArchive(current, parsed.removedAt, mode), ...(expiresAt === undefined ? {} : { expiresAt }), revision: existing?.revision ?? 0 }
    const draft: PendingDraft = { binding: { operation: pending.binding.operation, by: pending.binding.by, action: "remove", choice: pending.binding.choice },
      installationId: pending.installationId, basis: pending.basis, request: pending.request, target: pending.target }
    const admit = installAdmission(wired, { key: slot.key, draft, current: gate.current, access, reviewDeadline: 0,
      hostOpen: gate.open }, false)
    const progress = yield* finish({ slot, archive: expected, mode, choice: pending.binding.choice }, admit, gate.current)
    return progress.selected ? progress.debts : [...progress.debts, { plugin: slot.key.plugin, installationId: pending.installationId,
      operation: pending.binding.operation, phase: "recovery", code: "pending" } satisfies RetentionDebt]
  }).pipe(Effect.catch(() => Effect.succeed([{ plugin: slot.key.plugin, ...(slot.pending === undefined ? {} : {
    installationId: slot.pending.installationId, operation: slot.pending.binding.operation }), phase: "recovery", code: "storage-failed" } satisfies RetentionDebt])))
}
