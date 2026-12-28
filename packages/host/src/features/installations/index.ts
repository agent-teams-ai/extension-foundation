export type { Choices, Installation, Installations, NewInstallation, PluginKey } from "./contracts/installations.ts"
export type { ObjectId } from "./contracts/object.ts"
export type { PluginStates, StateRef, StateValue } from "./contracts/plugin-states.ts"
export type { PluginStorage, RecordKind, StoredRecord, ConditionalRecord, InstallationSlots } from "./contracts/storage.ts"
export type { Subject } from "./contracts/subject.ts"
export { AdmissionDenied, InvalidValue, NotFound, RevisionChanged, SelectionBlocked, StateCorrupt, StorageFailed } from "./contracts/errors.ts"

export type { Archive, Archived, ArchiveDeletionIntent } from "./contracts/archive.ts"
export type { RejectedCleanupWitness, StateRecord, StateSets } from "./contracts/state-sets.ts"
export type { Admission, AdmissionFacts, CleanupTarget, Head, InstallationSession, InstallationSlot, KeptVersion, OperationBinding, PendingDraft, PendingInstallation, PendingSwitch, Selection, SelectionProposal, SelectionRequest, SwitchReceipt } from "./contracts/selection.ts"

export { nextGenerationId } from "./domain/generation.ts"
