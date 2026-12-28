import type { Installation, InstallationSlot, PendingDraft, Subject } from "../ports/records.ts"
import type { RetainedArchive } from "../ports/retention.ts"

export function removalDraft(slot: InstallationSlot, current: Installation,
  input: { readonly operation: string; readonly by: Subject; readonly choice: string; readonly generationId: string; readonly archive: RetainedArchive }): PendingDraft {
  return { binding: { operation: input.operation, by: input.by, action: "remove", choice: input.choice }, installationId: current.installationId, basis: slot.basis,
    target: { version: current.version, digest: current.digest, source: current.source, data: current.data, at: input.archive.removedAt },
    request: { domainId: slot.domainId, attemptId: input.operation, basis: slot.basis,
      expectedHead: { generationId: current.generationId, revision: current.headRevision }, candidate: { generationId: input.generationId,
        closureId: current.digest, contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } } }
}
