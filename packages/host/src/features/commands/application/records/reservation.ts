import type { InstallationSlot, PendingDraft, PluginKey } from "../ports/records.ts"
import { reviewBytes } from "./version-decision.ts"
import { selectionFactBytes } from "./selection-facts.ts"

/** Compare owner-derived pending bytes to the original request, without inventing an accepted result. */
export function matchesReservation(expected: { readonly key: PluginKey; readonly domainId: string; readonly draft: PendingDraft }, fresh: InstallationSlot): boolean {
  const { draft } = expected, pending = fresh.pending
  return fresh.domainId === expected.domainId && fresh.key.area === expected.key.area && fresh.key.plugin === expected.key.plugin &&
    pending !== undefined && pending.basis === draft.basis && pending.installationId === draft.installationId &&
    (pending.selection === undefined || pending.selection.basis === pending.successorBasis) &&
    selectionFactBytes(pending.request) === selectionFactBytes(draft.request) &&
    reviewBytes({ ...pending.binding, acceptedAt: undefined, expiresAt: undefined }) === reviewBytes(draft.binding) &&
    reviewBytes(pending.target ?? null) === reviewBytes(draft.target ?? null) &&
    reviewBytes(pending.selection === undefined ? null : { ...pending.selection, basis: draft.selection?.basis }) === reviewBytes(draft.selection ?? null)
}
