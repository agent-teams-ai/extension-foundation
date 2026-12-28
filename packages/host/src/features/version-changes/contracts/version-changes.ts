import type { DataPlan, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"

export type { DataPlan, DataProblem } from "@extension-foundation/core"
export interface Affected {
  readonly plugin: string; readonly contribution: string; readonly target: string; readonly reason: "removed" | "changed"
}
/** Safe failure facts. The native executor's error object stays private to the implementation. */
export interface MigrationFailed {
  readonly _tag: "MigrationFailed"
  readonly state: string
  readonly step?: string
  readonly reason: "file" | "error" | "timeout" | "bad-value" | "one-way"
}
export interface DataOf { readonly manifest: Manifest; readonly digest: string; readonly set: string }
export interface VersionChanges {
  readonly data: (before: Manifest, after: Manifest) => DataPlan
  readonly affected: (before: Manifest, after: Manifest, others: readonly Manifest[]) => readonly Affected[]
  readonly migrate: (change: {
    readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly later?: DataOf; readonly keep: readonly string[]
  }) => Effect.Effect<void, MigrationFailed | StorageFailed>
  readonly takeBack: (change: {
    readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly before: string; readonly keep: readonly string[]
  }) => Effect.Effect<void, MigrationFailed | StorageFailed>
  readonly oneWay: (change: {
    readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly before: string
  }) => Effect.Effect<readonly { readonly state: string; readonly name: string }[], StorageFailed>
}
