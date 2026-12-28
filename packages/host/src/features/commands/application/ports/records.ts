import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure, MissingFailure, StorageFailure } from "./failures.ts"

export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface PluginKey {
  readonly area: string
  readonly plugin: string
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
export interface Installations {
  readonly get: (key: PluginKey) => Effect.Effect<Installation | undefined, Failure>
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Installation[]; readonly broken: readonly string[] }, Failure>
  readonly manifest: (area: string, digest: string) => Effect.Effect<Manifest, StorageFailure | MissingFailure>
  readonly create: (value: Pick<Installation, "key" | "version" | "digest" | "source" | "enabled" | "runsAs">, manifest: Manifest) => Effect.Effect<Installation, Failure>
  readonly save: (value: Installation) => Effect.Effect<Installation, Failure>
  readonly remove: (key: PluginKey, revision: number) => Effect.Effect<void, Failure>
  readonly choices: (area: string) => Effect.Effect<Choices, Failure>
  readonly saveChoices: (area: string, value: Choices) => Effect.Effect<Choices, Failure>
}
export interface PluginData {
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure>
  readonly moveObject: (
    area: string,
    from: { readonly type: string; readonly id: readonly string[] },
    to: { readonly type: string; readonly id: readonly string[] } | undefined,
  ) => Effect.Effect<void, Failure>
}
export interface Files {
  readonly put: (digest: string, files: ReadonlyMap<string, Uint8Array>) => Promise<void>
}
export interface Opened {
  readonly digest: string
  readonly manifest: Manifest
  readonly files: ReadonlyMap<string, Uint8Array>
}
export interface Packages {
  readonly open: (source: string, signal: AbortSignal) => Effect.Effect<Opened, Failure>
}
export interface Capabilities {
  readonly list: () => readonly {
    readonly id: string
    readonly contract: string
    /** A group: the capabilities a grant for it is made of. */
    readonly parts?: readonly string[]
  }[]
}
export type Payload = Json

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

export interface InstallationSlot {
  readonly domainId: string; readonly generationSequence: number; readonly key: PluginKey
  readonly revision: number; readonly condition: string; readonly basis: string
  readonly installation?: Installation; readonly pending?: PendingSwitch; readonly receipts: readonly SwitchReceipt[]
}
export interface AdmissionFacts {
  readonly key: PluginKey; readonly binding: OperationBinding
  readonly installationId: string; readonly request: SelectionRequest
}
export type Admission<E, R> = (facts: AdmissionFacts) => Effect.Effect<void, E, R>
export interface PendingInstallation { readonly key: PluginKey; readonly revision: number; readonly pending: PendingSwitch }

/** Business publication has no unadmitted fallback. */
export interface Selection {
  readonly pending: (area: string) => Effect.Effect<readonly PendingInstallation[], Failure>
  readonly observe: (key: PluginKey) => Effect.Effect<InstallationSlot, Failure>
  readonly reserveAdmitted: <E, R>(slot: InstallationSlot, draft: PendingDraft, admit: Admission<E, R>) => Effect.Effect<InstallationSlot, Failure | E, R>
  readonly completeAdmitted: <E, R>(slot: InstallationSlot, result: { readonly receipt: SwitchReceipt; readonly installation?: Installation }, admit: Admission<E, R>) => Effect.Effect<InstallationSlot, Failure | E, R>
  readonly outcome: (key: PluginKey, operation: string) => Effect.Effect<PendingSwitch | SwitchReceipt | undefined, Failure>
}
/** This technical facet cannot commit a new business selection. */
export interface TechnicalSelection {
  readonly observe: Selection["observe"]
  readonly outcome: Selection["outcome"]
  readonly resume: (slot: InstallationSlot) => Effect.Effect<InstallationSlot, Failure>
  readonly reject: (slot: InstallationSlot, receipt: Extract<SwitchReceipt, { readonly status: "rejected" }>) => Effect.Effect<InstallationSlot, Failure>
}
