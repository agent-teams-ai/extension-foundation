import type { Effect } from "effect"
import type { Failure, Failures } from "./failures.ts"
import type { Installation, PendingSwitch, PluginKey, SwitchReceipt } from "./records.ts"
import type { Report } from "./runtime.ts"

export interface DeletionIntent { readonly operation: string; readonly at: number; readonly reason: "explicit" | "expired" }
export interface RetainedArchive {
  readonly key: PluginKey; readonly installationId: string; readonly revision: number
  readonly version: string; readonly digest: string; readonly source: string; readonly data: string
  readonly generation: number; readonly removedAt: number; readonly expiresAt?: number; readonly deleting?: DeletionIntent
}
export interface RetentionSlot {
  readonly key: PluginKey; readonly revision: number; readonly condition: string; readonly basis: string
  readonly domainId: string; readonly generationSequence: number; readonly installation?: Installation
  readonly pending?: PendingSwitch; readonly receipts: readonly SwitchReceipt[]
}
export interface RetentionPorts {
  readonly newOperation: () => string
  readonly authorize: () => Effect.Effect<void, Failure>
  readonly failures: Pick<Failures, "revision" | "storage">
  readonly selections: {
    readonly observe: (key: PluginKey) => Effect.Effect<RetentionSlot, Failure>
    readonly complete: (slot: RetentionSlot, result: { readonly receipt: SwitchReceipt }) => Effect.Effect<RetentionSlot, Failure>
  }
  readonly archive: {
    readonly beginDelete: (key: PluginKey, request: { readonly installationId: string; readonly revision: number; readonly intent: DeletionIntent }) => Effect.Effect<RetainedArchive, Failure>
    readonly get: (key: PluginKey) => Effect.Effect<RetainedArchive | undefined, Failure>
    readonly list: (area: string) => Effect.Effect<readonly RetainedArchive[], Failure>
    readonly put: (value: RetainedArchive, expected: number | undefined) => Effect.Effect<void, Failure>
    readonly remove: (key: PluginKey, installationId: string, revision: number) => Effect.Effect<void, Failure>
    readonly collectManifests: (area: string) => Effect.Effect<void, Failure>
  }
  /** Captures matching native generation before awaiting; never retires a replacement by textual key. */
  readonly retireWork: (expected: Installation) => Effect.Effect<Report, Failure>
  readonly questions: { readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure> }
  readonly grants: { readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure> }
  readonly settings: {
    readonly retire: (key: PluginKey, request: { readonly installationId: string; readonly what: "secrets" | "all" }) => Effect.Effect<void, Failure>
  }
  readonly data: {
    readonly removeAll: (key: PluginKey, approval: { readonly installationId: string; readonly archiveRevision: number }) => Effect.Effect<void, Failure>
  }
}
/** Cleanup consumes no runtime retirement or permission-removal authority. */
export type ArchiveCleanupPorts = Pick<RetentionPorts, "newOperation" | "authorize" | "failures" | "archive" | "settings" | "data"> & {
  readonly selections: Pick<RetentionPorts["selections"], "observe">
}
export interface ArchiveMaintenancePorts extends ArchiveCleanupPorts {
  /** Technical completion of an already committed, exactly reviewed archive reuse. */
  readonly finishReuse: (archive: RetainedArchive) => Effect.Effect<boolean, Failure>
  readonly change: <A, E>(work: Effect.Effect<A, E>) => Effect.Effect<A, E>
}
export interface RetentionDebt {
  readonly plugin?: string; readonly installationId?: string; readonly operation?: string; readonly set?: string; readonly phase: "retirement" | "data" | "settings" | "archive" | "manifest-collection" | "recovery"
  readonly code: "pending" | "revision-changed" | "storage-failed" | "recovery-required"
}
export interface RemovalIntent {
  readonly slot: RetentionSlot; readonly archive: RetainedArchive; readonly mode: "keep" | "delete"; readonly choice: string
}
export interface RemovalProgress { readonly selected: boolean; readonly operation: string; readonly debts: readonly RetentionDebt[] }
