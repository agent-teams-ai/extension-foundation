import type { DataPlan, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure } from "./failures.ts"
import type { Installation, PluginKey } from "./records.ts"

export interface DataOf { readonly manifest: Manifest; readonly digest: string; readonly set: string }
export interface Affected { readonly plugin: string; readonly contribution: string; readonly target: string; readonly reason: "removed" | "changed" }
export interface VersionPlanning {
  readonly plan: (input: { readonly from: DataOf; readonly to: DataOf; readonly later?: DataOf }) => DataPlan
  readonly affected: (before: Manifest, after: Manifest, others: readonly Manifest[]) => readonly Affected[]
  readonly oneWay: (change: { readonly key: PluginKey; readonly from: DataOf; readonly to: DataOf; readonly before: string }) =>
    Effect.Effect<readonly { readonly state: string; readonly name: string }[], Failure>
  readonly newer: (installed: readonly Installation[]) => Effect.Effect<{ readonly items: readonly { readonly plugin: string; readonly version: string; readonly source: string; readonly at: number }[]; readonly failed: readonly string[] }>
}
