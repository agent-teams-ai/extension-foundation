import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { StorageFailed } from "./errors.ts"
import type { CleanupTarget } from "./selection.ts"
import type { PluginKey } from "./installations.ts"

export interface StateRecord {
  readonly state: string; readonly owner: string; readonly item: string; readonly value: Json
  readonly activity: string; readonly madeFrom?: string
}
export interface StageRequest {
  readonly key: PluginKey; readonly set: string; readonly manifest: Manifest; readonly digest: string
}
export interface StateSetWriter {
  readonly write: (record: StateRecord) => Effect.Effect<void, StorageFailed>
}
/** Borrowed only inside canonical rejected cleanup. Never a raw settings-purge authority. */
export interface RejectedCleanupWitness {
  readonly key: PluginKey; readonly target: CleanupTarget
  readonly check: Effect.Effect<void, StorageFailed>
}
export interface StateSets {
  readonly pendingCleanup: (area: string) => Effect.Effect<readonly { readonly key: PluginKey; readonly target: CleanupTarget }[], StorageFailed>
  readonly cleanupRejected: (key: PluginKey, target: CleanupTarget, before: (witness: RejectedCleanupWitness) => Effect.Effect<void, StorageFailed>) => Effect.Effect<void, StorageFailed>
  readonly retain: (key: PluginKey, set: string, digest: string) => Effect.Effect<void, StorageFailed, Scope.Scope>
  readonly read: (key: PluginKey, set: string, state?: string) => Effect.Effect<readonly StateRecord[], StorageFailed>
  readonly stage: <A, E, R>(request: StageRequest, use: (writer: StateSetWriter) => Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailed, R>
  /** The owner rechecks durable and runtime holds before each destructive pass. */
  readonly keepOnly: (key: PluginKey, sets: readonly string[]) => Effect.Effect<void, StorageFailed>
}
