import type { Json, Manifest } from "@extension-foundation/core"
import type { Cause, Effect } from "effect"

export interface PluginKey { readonly area: string; readonly plugin: string }
export interface DataOf { readonly manifest: Manifest; readonly digest: string; readonly set: string }
export interface StateRecord {
  readonly state: string; readonly owner: string; readonly item: string; readonly value: Json
  readonly activity: string; readonly madeFrom?: string
}
export type StorageFailure = Cause.YieldableError & { readonly _tag: "StorageFailed"; readonly cause: unknown }
export interface StateSetWriter {
  readonly write: (record: StateRecord) => Effect.Effect<void, StorageFailure>
}
export interface StateSets {
  readonly read: (key: PluginKey, set: string, state?: string) => Effect.Effect<readonly StateRecord[], StorageFailure>
  /** The owner reserves and fences this staging target and retains unresolved cleanup itself. */
  readonly stage: <A, E, R>(request: { readonly key: PluginKey; readonly set: string; readonly manifest: Manifest; readonly digest: string },
    use: (writer: StateSetWriter) => Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
}
export interface Files { readonly load: (digest: string, path: string) => Promise<unknown> }
export interface Dependencies {
  readonly sets: StateSets
  readonly files: Files
  readonly storageFailure: (cause: unknown) => StorageFailure
}
export interface Change {
  readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly keep: readonly string[]
  readonly later?: DataOf
}
export interface ReverseChange {
  readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly before: string; readonly keep: readonly string[]
}
