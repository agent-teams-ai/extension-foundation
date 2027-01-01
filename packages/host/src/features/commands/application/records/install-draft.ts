import type { Item } from "../ports/permissions.ts"
import type { PendingDraft, SelectionProposal } from "../ports/records.ts"
import type { InstallInput } from "./install-attempt.ts"

export function installDraft<Permission extends Item>(input: InstallInput<Permission>, at: number): PendingDraft {
  const { slot, facts, preview } = input, key = slot.key
  const selection: SelectionProposal = { key, domainId: slot.domainId, installationId: facts.installationId,
    generationId: facts.generationId, headRevision: facts.headRevision, basis: facts.headRevision, generation: 1,
    data: facts.data, digest: facts.digest, version: preview.manifest.version, source: facts.source, enabled: true, runsAs: input.by,
    ...(input.data.kind === "fresh" ? {} : { previous: { version: input.data.archive.version, digest: input.data.archive.digest,
      source: input.data.archive.source, data: input.data.archive.data, at: input.data.archive.removedAt } }) }
  return { binding: { operation: input.operation, by: input.by, action: "install", choice: input.bindingChoice },
    installationId: facts.installationId, basis: slot.basis, selection,
    request: { domainId: slot.domainId, attemptId: input.operation, basis: slot.basis,
      candidate: { generationId: facts.generationId, closureId: facts.digest,
        contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    target: { version: selection.version, digest: selection.digest, source: selection.source, data: selection.data, at } }
}
