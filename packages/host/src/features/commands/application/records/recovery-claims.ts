import type { RecoveryClaims } from "../ports/recovery.ts"
import type { InstallationSlot, PendingSwitch } from "../ports/records.ts"
import { selectionFactBytes } from "./selection-facts.ts"

export const recoveryFact = (slot: { readonly domainId: string; readonly pending: Pick<PendingSwitch, "installationId" | "payload" | "binding" | "request"> }) =>
  JSON.stringify([slot.domainId, slot.pending.installationId, slot.pending.payload, selectionFactBytes(slot.pending.binding), selectionFactBytes(slot.pending.request)])
/** Called only by the original supervised writer once its Host-owned publication work has returned. */
export const settledRecovery = (claims: RecoveryClaims, slot: InstallationSlot, reason?: string): void => {
  const pending = slot.pending
  if (pending === undefined) { return }
  const id = JSON.stringify([slot.key.plugin, pending.binding.operation])
  if (claims.size >= 10_000 && !claims.has(id)) { return }
  const safe = new Set(["revision-changed", "not-allowed", "stale-review", "authorization-unavailable", "cancelled", "plugin-busy",
    "manifest-write-failed", "artifact-read-failed", "artifact-write-failed", "staging-failed", "settings-reuse-failed", "change-refused", "runtime-unavailable"])
  claims.set(id, { owner: pending.owner,
    fact: recoveryFact({ domainId: slot.domainId, pending }), origin: "settled", ...(reason !== undefined && safe.has(reason) ? { reason } : {}) })
}

export const removalRecovery = (claims: RecoveryClaims, slot: InstallationSlot): void => {
  settledRecovery(claims, slot)
  const operation = slot.pending?.binding.operation
  if (operation === undefined) { return }
  const id = JSON.stringify([slot.key.plugin, operation]), proof = claims.get(id)
  if (proof !== undefined && proof.origin !== "reservation") { claims.set(id, { ...proof, origin: "removal" }) }
}
