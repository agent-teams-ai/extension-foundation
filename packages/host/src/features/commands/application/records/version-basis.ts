import type { Head, Installation, InstallationSlot, PendingSwitch, SelectionProposal } from "../ports/records.ts"
import type { VersionApplicationInput } from "../ports/version-application.ts"
import type { AreaState } from "./area-state.ts"
import { sameRunningSelection } from "./area-state.ts"

export const versionSourceMatches = (initial: InstallationSlot, current: Installation, accepted: PendingSwitch, expectedHead: Head | undefined): accepted is PendingSwitch & { readonly selection: SelectionProposal } =>
  initial.installation !== undefined && sameRunningSelection(initial.installation, current) &&
  accepted.installationId === current.installationId && accepted.selection !== undefined &&
  expectedHead !== undefined && expectedHead.generationId === current.generationId && expectedHead.revision === current.headRevision &&
  ["update", "rollback"].includes(accepted.binding.action)

export const versionCandidateMatches = (selected: SelectionProposal, accepted: PendingSwitch, input: VersionApplicationInput, state: Pick<AreaState, "area">): boolean =>
  selected.digest === accepted.request.candidate.closureId && selected.generationId === accepted.request.candidate.generationId &&
  selected.key.area === state.area && selected.key.plugin === input.current.key.plugin &&
  input.targetManifest.id === selected.key.plugin && input.targetManifest.version === selected.version
