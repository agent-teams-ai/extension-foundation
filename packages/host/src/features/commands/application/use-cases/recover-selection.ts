import { recoveryFact as factOf } from "../records/recovery-claims.ts"
import type { RecoveryClaims } from "../ports/recovery.ts"
import { Effect } from "effect"
import type { Failure, Failures } from "../ports/failures.ts"
import type { Installation, InstallationSlot, PendingInstallation, PendingSwitch, Selection, SwitchReceipt, TechnicalSelection } from "../ports/records.ts"
import type { RetentionDebt } from "../ports/retention.ts"
import { selectionFactBytes } from "../records/selection-facts.ts"
import { rejectInstall } from "./reject-install.ts"
import { matchesReservation } from "../records/reservation.ts"

export interface Recovering {
  readonly session: { readonly exclusiveOwner: Effect.Effect<string, Failure> }
  readonly selection: Pick<Selection, "pending">
  readonly technicalSelection: TechnicalSelection
  readonly failures: Pick<Failures, "revision">
  readonly recoverRemoval: (slot: InstallationSlot) => Effect.Effect<readonly RetentionDebt[], unknown>
  readonly restoreCommitted: (selected: Installation) => Effect.Effect<void, unknown>
}
const matches = (pending: PendingSwitch, saved: PendingSwitch) => pending.installationId === saved.installationId && pending.payload === saved.payload &&
  selectionFactBytes(pending.binding) === selectionFactBytes(saved.binding) && selectionFactBytes(pending.request) === selectionFactBytes(saved.request)
const owed = (item: PendingInstallation): RetentionDebt => ({ plugin: item.key.plugin, installationId: item.pending.installationId,
  operation: item.pending.binding.operation, phase: "recovery", code: "pending" })

const claimKey = (text: string) => {
  try {
    const parsed: unknown = JSON.parse(text)
    if (!Array.isArray(parsed)) {return}
    const values: readonly unknown[] = parsed
    const plugin = values.at(0), operation = values.at(1)
    if (typeof plugin !== "string" || typeof operation !== "string") {return}
    return { plugin, operation }
  } catch { return }
}

const selectedReceipt = (selected: Installation | undefined, receipt: Extract<SwitchReceipt, { readonly status: "committed" }>): selected is Installation =>
  selected !== undefined && selected.installationId === receipt.installationId && selected.generationId === receipt.request.candidate.generationId &&
  selected.digest === receipt.request.candidate.closureId && receipt.head?.generationId === selected.generationId && receipt.head.revision === selected.headRevision

/** A finished original Host publisher may need only canonical activation after a lost observation. */
const restoreCompleted = (deps: Recovering, slot: InstallationSlot, operation: string, claims: RecoveryClaims) => Effect.gen(function* () {
  const id = JSON.stringify([slot.key.plugin, operation])
  const claim = claims.get(id)
  if (claim?.origin === "reservation" && (!claim.settled() || slot.pending?.binding.operation === operation && matchesReservation(claim.expected, slot))) {
    return [{ plugin: slot.key.plugin, installationId: claim.expected.draft.installationId, operation, phase: "recovery" as const, code: "pending" as const }]
  }
  if (claim?.origin !== "settled") { claims.delete(id); return [] }
  if (slot.pending?.binding.operation === operation && factOf({ domainId: slot.domainId, pending: slot.pending }) === claim.fact) {
    return [{ plugin: slot.key.plugin, installationId: slot.pending.installationId, operation, phase: "recovery" as const, code: "pending" as const }]
  }
  const receipt = slot.receipts.find(one => one.binding.operation === operation && factOf({ domainId: slot.domainId, pending: one }) === claim.fact)
  if (receipt === undefined || receipt.status === "rejected") { claims.delete(id); return [] }
  const selected = slot.installation
  if (selected !== undefined && (selected.key.area !== slot.key.area || selected.key.plugin !== slot.key.plugin || selected.domainId !== slot.domainId)) {
    return yield* Effect.fail(deps.failures.revision(slot.key.plugin))
  }
  if (!selectedReceipt(selected, receipt)) {claims.delete(id); return []}
  if (slot.pending !== undefined) { return [{ plugin: slot.key.plugin, installationId: receipt.installationId, operation, phase: "recovery" as const, code: "pending" as const }] }
  yield* deps.restoreCommitted(selected)
  claims.delete(id)
  return []
})

const hasPending = (slot: InstallationSlot): slot is InstallationSlot & { readonly pending: PendingSwitch } => slot.pending !== undefined

const claimForResume = (claims: RecoveryClaims, slot: InstallationSlot & { readonly pending: PendingSwitch }, owner: string) => {
  const id = JSON.stringify([slot.key.plugin, slot.pending.binding.operation])
  const fact = factOf({ domainId: slot.domainId, pending: slot.pending })
  let claimed = claims.get(id)
  if (claimed?.origin === "reservation") {
    if (!claimed.settled()) {return { ok: false as const }}
    if (!matchesReservation(claimed.expected, slot) || (slot.pending.owner === owner && slot.pending.stageClaimed === true)) {
      claims.delete(id)
      return { ok: false as const }
    }
    claimed = { owner, fact, origin: "settled" }
    claims.set(id, claimed)
  }
  if (slot.pending.owner === owner && (claimed?.owner !== owner || claimed.fact !== fact)) {return { ok: false as const }}
  if (claimed === undefined && claims.size >= 10_000) {return { ok: false as const }}
  claims.set(id, { owner, fact, ...(claimed?.origin === undefined ? {} : { origin: claimed.origin, ...(claimed.reason === undefined ? {} : { reason: claimed.reason }) }) })
  return { ok: true as const, reason: claimed?.origin === "settled" && claimed.reason !== undefined ? claimed.reason : "recovery-required" }
}

/** Previous-process exclusion fences its publisher; an unconfirmed stage can never become a ready candidate. */
const recoverOne = (deps: Recovering, item: PendingInstallation, owner: string, claims: RecoveryClaims) => Effect.gen(function* () {
  const id = JSON.stringify([item.key.plugin, item.pending.binding.operation])
  const inFlight = claims.get(id)
  if (inFlight?.origin === "reservation" && !inFlight.settled()) { return [owed(item)] }
  const fresh = yield* deps.technicalSelection.observe(item.key)
  if (!hasPending(fresh)) { return yield* restoreCompleted(deps, fresh, item.pending.binding.operation, claims) }
  if (!matches(fresh.pending, item.pending)) { claims.delete(id); return [owed(item)] }
  const proof = claimForResume(claims, fresh, owner)
  if (!proof.ok) {return [owed(item)]}
  const resumed = yield* deps.technicalSelection.resume(fresh)
  const accepted = resumed.pending
  if (accepted === undefined || accepted.owner !== owner || !matches(accepted, item.pending)) { return [owed(item)] }
  // This continues the original accepted retirement; generic recovery must never revive its old selection.
  if (accepted.binding.action === "remove") { return yield* deps.recoverRemoval(resumed) }
  const rejectionReason = proof.reason
  const rejected = rejectInstall(deps.technicalSelection, resumed, rejectionReason, deps.failures.revision(item.key.plugin)).pipe(Effect.as(true),
    Effect.catch((failure) => Effect.gen(function* () {
      const outcome = yield* deps.technicalSelection.outcome(item.key, item.pending.binding.operation)
      if (outcome === undefined || !("status" in outcome) || outcome.payload !== accepted.payload ||
        outcome.installationId !== accepted.installationId || selectionFactBytes(outcome.request) !== selectionFactBytes(accepted.request) ||
        selectionFactBytes(outcome.binding) !== selectionFactBytes(accepted.binding)) { return yield* Effect.fail(failure) }
      return outcome.status === "rejected"
    })),
  )
  const fenced = yield* rejected
  claims.delete(id)
  if (!fenced) { return [] }
  return accepted.target === undefined ? [] : [{ ...owed(item), phase: "data" as const, set: accepted.target.data, code: "recovery-required" as const }]
})

/** Discovery is passive. Each actual recovery reobserves the exact slot under the borrowed exclusive profile. */
export const recoverSelections = (deps: Recovering, area: string, claims: RecoveryClaims) => Effect.gen(function* () {
  const owner = yield* deps.session.exclusiveOwner
  if (owner.length === 0) { return [{ phase: "recovery", code: "pending" } satisfies RetentionDebt] }
  const listed = yield* deps.selection.pending(area)
  const ids = new Set(listed.map((item) => JSON.stringify([item.key.plugin, item.pending.binding.operation])))
  const debts: RetentionDebt[] = []
  const knownClaims = [...claims.keys()]
  for (const id of knownClaims) {
    if (ids.has(id)) { continue }
    const inFlight = claims.get(id)
    if (inFlight?.origin === "reservation" && !inFlight.settled()) {
      debts.push({ plugin: inFlight.expected.key.plugin, installationId: inFlight.expected.draft.installationId,
        operation: inFlight.expected.draft.binding.operation, phase: "recovery", code: "pending" })
      continue
    }
    const parsed = claimKey(id)
    if (parsed === undefined) {claims.delete(id); continue}
    const { plugin, operation } = parsed
    const debt: RetentionDebt = { plugin, operation, phase: "recovery", code: "pending" }
    debts.push(...(yield* deps.technicalSelection.observe({ area, plugin }).pipe(
      Effect.flatMap(slot => restoreCompleted(deps, slot, operation, claims)), Effect.catch(() => Effect.succeed([debt])))))
  }
  for (const item of listed) { debts.push(...(yield* recoverOne(deps, item, owner, claims).pipe(Effect.catch(() => Effect.succeed([owed(item)]))))) }
  return debts
}).pipe(Effect.catch(() => Effect.succeed([{ phase: "recovery", code: "storage-failed" } satisfies RetentionDebt])))
