import type { Effect } from "effect"
import type { AdmissionDenied, RevisionChanged, SelectionBlocked, StorageFailed } from "./errors.ts"
import type { Installation, PluginKey } from "./installations.ts"
import type { Subject } from "./subject.ts"
export interface Head { readonly generationId: string; readonly revision: string }
export interface KeptVersion {
  readonly version: string; readonly digest: string; readonly source: string; readonly data: string; readonly at: number
}
/** The inert publication grammar; native LMU handles remain in running. */
export interface SelectionRequest {
  readonly domainId: string; readonly attemptId: string; readonly basis: string
  readonly expectedHead?: Head
  readonly candidate: {
    readonly generationId: string; readonly closureId: string
    readonly contract: { readonly id: string; readonly revision: string }
    readonly profile: "cooperative-operation-v1"
  }
}
export interface OperationBinding {
  readonly operation: string; readonly by: Subject
  readonly action: "install" | "update" | "rollback" | "remove"
  readonly choice: string; readonly acceptedAt: number; readonly expiresAt: number
}
export type SelectionProposal = Omit<Installation, "revision" | "pending" | "receipts" | "generationSequence">
export interface PendingSwitch {
  readonly binding: OperationBinding; readonly installationId: string
  readonly stageClaimed?: true
  readonly payload: string; readonly successorBasis: string
  readonly request: SelectionRequest; readonly owner: string; readonly basis: string
  readonly target?: KeptVersion
  readonly selection?: SelectionProposal
}
export type PendingDraft = Omit<PendingSwitch, "owner" | "binding" | "payload" | "successorBasis" | "stageClaimed"> & {
  readonly binding: Omit<OperationBinding, "acceptedAt" | "expiresAt">
}
export type SwitchReceipt = {
  readonly binding: OperationBinding; readonly installationId: string; readonly request: SelectionRequest; readonly payload: string
} & (
  | { readonly status: "committed"; readonly previousHead?: Head; readonly head?: Head }
  | { readonly status: "rejected"; readonly previousHead?: Head; readonly reason: string }
)
/** The same durable slot remains after removal. No data or credentials are retained here. */
export interface CleanupTarget { readonly attemptId: string; readonly installationId: string; readonly data: string; readonly digest: string }
export interface InstallationSlot {
  readonly cleanup?: readonly CleanupTarget[]
  readonly domainId: string; readonly generationSequence: number
  readonly key: PluginKey; readonly revision: number; readonly condition: string; readonly basis: string
  readonly installation?: Installation; readonly pending?: PendingSwitch; readonly receipts: readonly SwitchReceipt[]
}
/** A passive discovery snapshot, never a mutation condition or authority to retry. */
export interface PendingInstallation { readonly key: PluginKey; readonly revision: number; readonly pending: PendingSwitch }
/** Exact immutable facts from the final owner read; checking rights does not make ACL changes atomic with storage. */
export interface AdmissionFacts {
  readonly key: PluginKey; readonly binding: OperationBinding
  readonly installationId: string; readonly request: SelectionRequest
}
/** Readonly rights checks, bounded to five seconds by the owner. Never reenter custody. */
export type Admission<E, R> = (facts: AdmissionFacts) => Effect.Effect<void, E, R>
export interface Selection {
  readonly pending: (area: string) => Effect.Effect<readonly PendingInstallation[], StorageFailed>
  readonly observe: (key: PluginKey) => Effect.Effect<InstallationSlot, StorageFailed>
  /** Trusted owner operations only; business callers must use reserveAdmitted. */
  readonly reserve: (slot: InstallationSlot, pending: PendingDraft) =>
    Effect.Effect<InstallationSlot, StorageFailed | RevisionChanged | SelectionBlocked>
  readonly reserveAdmitted: <E, R>(slot: InstallationSlot, pending: PendingDraft, admit: Admission<E, R>) =>
    Effect.Effect<InstallationSlot, StorageFailed | RevisionChanged | SelectionBlocked | AdmissionDenied | E, R>
  /** Recovery changes custody only after the storage adapter has excluded the previous writer. */
  readonly resume: (slot: InstallationSlot) => Effect.Effect<InstallationSlot, StorageFailed | RevisionChanged>
  /** Trusted technical rejection/outcome paths; a new business head uses completeAdmitted. */
  readonly complete: (slot: InstallationSlot, result: {
    readonly receipt: SwitchReceipt; readonly installation?: Installation
  }) => Effect.Effect<InstallationSlot, StorageFailed | RevisionChanged>
  readonly completeAdmitted: <E, R>(slot: InstallationSlot, result: {
    readonly receipt: SwitchReceipt; readonly installation?: Installation
  }, admit: Admission<E, R>) => Effect.Effect<InstallationSlot, StorageFailed | RevisionChanged | AdmissionDenied | E, R>
  /** Historical facts, never a grant or evidence of adoption. Undefined proves no outcome. */
  readonly outcome: (key: PluginKey, operation: string) =>
    Effect.Effect<PendingSwitch | SwitchReceipt | undefined, StorageFailed>
}
/** A borrowed observation of the already acquired exclusive storage profile. */
export interface InstallationSession { readonly exclusiveOwner: Effect.Effect<string, StorageFailed> }
