import type { Json } from "@extension-foundation/core"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface Installation {
  readonly key: PluginKey
  readonly revision: number
  readonly domainId: string
  readonly generationSequence: number
  readonly installationId: string
  readonly generationId: string
  readonly headRevision: string
  readonly basis: string
  readonly generation: number
  readonly data: string
  readonly previous?: KeptVersion
  readonly later?: KeptVersion
  readonly pending?: PendingSwitch
  readonly receipts?: readonly SwitchReceipt[]
  readonly version: string
  readonly digest: string
  readonly source: string
  readonly enabled: boolean
  readonly runsAs: Subject
}
export interface Choices {
  readonly revision: number
  readonly picked: { readonly [target: string]: string }
  readonly order: { readonly [target: string]: readonly string[] }
}
export interface StateRef {
  readonly installation?: { readonly installationId: string; readonly generationId: string; readonly data: string }
  readonly key: PluginKey
  readonly state: string
  readonly subject: Subject
  readonly itemKey?: Json
}
export interface StateValue {
  readonly revision: number
  readonly value: Json
  readonly activity: string | undefined
}
export interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}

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
