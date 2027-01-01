import { nextGenerationId } from "../../../src/features/installations/domain/generation.ts"
import type { InstallationSlot, PendingDraft, SwitchReceipt } from "../../../src/features/installations/contracts/selection.ts"
import type { Installation } from "../../../src/features/installations/contracts/installations.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"

const proposalOf = (partial: Partial<Installation>) => {
  const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...proposal } = installationOf(partial)
  return proposal
}

export const draftOf = (slot: InstallationSlot, name: string): PendingDraft => ({
  binding: { operation: `operation:${name}`, by: { kind: "person", id: "ann" }, action: slot.installation === undefined ? "install" : "update", choice: "keep" },
  installationId: slot.installation?.installationId ?? `installation:${name}`,
  basis: slot.basis,
  selection: proposalOf({
    ...slot.installation, domainId: slot.domainId, key: slot.key, installationId: slot.installation?.installationId ?? `installation:${name}`,
    version: "2.0.0", digest: `sha256:${name}`, source: "test", data: `set:${name}`,
    generationId: nextGenerationId(slot)!, headRevision: `head:attempt:${name}`, basis: `basis:${name}`,
    generation: (slot.installation?.generation ?? 0) + 1,
  }),
  request: {
    domainId: slot.domainId, attemptId: `attempt:${name}`, basis: slot.basis,
    ...(slot.installation === undefined ? {} : { expectedHead: { generationId: slot.installation.generationId, revision: slot.installation.headRevision } }),
    candidate: { generationId: nextGenerationId(slot)!, closureId: `closure:${name}`, contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" },
  },
  target: { version: "2.0.0", digest: `sha256:${name}`, source: "test", data: `set:${name}`, at: 0 },
})

export const committedOf = (slot: InstallationSlot): { readonly receipt: SwitchReceipt; readonly installation: Installation } => {
  const pending = slot.pending!
  const installation = installationOf(pending.selection!)
  return {
    installation,
    receipt: {
      status: "committed", payload: pending.payload, binding: pending.binding, installationId: pending.installationId, request: pending.request,
      ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }),
      head: { generationId: installation.generationId, revision: installation.headRevision },
    },
  }
}
