import { Effect } from "effect"
import { nextGenerationId } from "../../domain/generation.ts"
import { sameSelectionFact } from "../../domain/selection-record.ts"
import type { InstallationSlot, PendingDraft, SelectionProposal, KeptVersion } from "../ports/installation.ts"
import type { SelectionRecords } from "./selection.ts"

const headOf = (slot: InstallationSlot) => slot.installation === undefined ? undefined : {
  generationId: slot.installation.generationId, revision: slot.installation.headRevision,
}

const matchesTarget = (proposal: SelectionProposal, target: KeptVersion | undefined): boolean => target === undefined || sameSelectionFact(
  { version: proposal.version, digest: proposal.digest, source: proposal.source, data: proposal.data },
  { version: target.version, digest: target.digest, source: target.source, data: target.data },
)
const matchesProposal = (current: InstallationSlot, draft: PendingDraft): boolean => {
  const selected = current.installation
  const proposal = draft.selection
  if (draft.binding.action === "remove") { return proposal === undefined }
  if (proposal === undefined) { return false }
  return !(proposal.domainId !== current.domainId || proposal.installationId !== draft.installationId || !sameSelectionFact(proposal.key, current.key) ||
      proposal.generationId !== draft.request.candidate.generationId || proposal.generationId === selected?.generationId || proposal.basis === current.basis || proposal.headRevision === draft.request.expectedHead?.revision ||
      proposal.generation !== (selected?.generation ?? 0) + 1) && matchesTarget(proposal, draft.target)
}
const validateSource = (records: SelectionRecords, seen: InstallationSlot, current: InstallationSlot, draft: PendingDraft) => Effect.gen(function* () {
  if (current.condition !== seen.condition || current.basis !== draft.basis || draft.request.basis !== draft.basis) {
    return yield* records.failures.revision(seen.key.plugin)
  }
  if (current.pending !== undefined) {return yield* records.blocked("pending", [current.pending.binding.operation])}
  const selected = current.installation
  if (!sameSelectionFact(headOf(current), draft.request.expectedHead) ||
    (selected === undefined ? draft.binding.action !== "install" : draft.binding.action === "install" || selected.installationId !== draft.installationId)) {
    return yield* records.failures.revision(seen.key.plugin)
  }
})
const validateCandidate = (records: SelectionRecords, seen: InstallationSlot, current: InstallationSlot, draft: PendingDraft) => Effect.gen(function* () {
  const selected = current.installation
  const issued = nextGenerationId(current)
  if (issued === undefined) {return yield* records.blocked("capacity", current.receipts.map(one => one.binding.operation))}
  const candidate = draft.request.candidate.generationId
  const retained = new Set(current.receipts.flatMap(one => [one.request.candidate.generationId, one.request.expectedHead?.generationId, one.previousHead?.generationId, one.status === "committed" ? one.head?.generationId : undefined]))
  if (candidate === selected?.generationId || retained.has(candidate) || draft.request.domainId !== current.domainId || candidate !== issued) {
    return yield* records.failures.revision(seen.key.plugin)
  }
})
export const validateReservation = (records: SelectionRecords, seen: InstallationSlot, current: InstallationSlot, draft: PendingDraft) => Effect.gen(function* () {
  yield* validateSource(records, seen, current, draft)
  yield* validateCandidate(records, seen, current, draft)
  if (!matchesProposal(current, draft)) { return yield* records.failures.revision(seen.key.plugin) }
})
