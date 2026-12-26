import type { EffectKind, Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Caller } from "../../access/contracts/capabilities.ts"
import type { StorageFailed } from "../../installations/contracts/errors.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface HistoryObject { readonly type: string; readonly id: readonly string[]; readonly revision?: string }
export type HistoryLine =
  | { readonly kind: "started"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string; readonly outer?: string; readonly root: string; readonly subject: Subject; readonly caller?: Caller; readonly target: string; readonly effect: EffectKind; readonly objects: readonly HistoryObject[] }
  | { readonly kind: "finished"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string; readonly plugin?: string; readonly result: string; readonly objects: readonly HistoryObject[]; readonly unknownObjects?: true }
  | { readonly kind: "decision"; readonly id: string; readonly area: string; readonly at: number; readonly plugin: string; readonly by: Subject; readonly what: string; readonly target?: string; readonly objects: readonly HistoryObject[] }
/** Implemented by the application. */
export interface PluginHistory {
  readonly append: (line: HistoryLine) => Promise<void>            // the same id twice is one line
  readonly query: (filter: { readonly area: string; readonly plugin?: string; readonly object?: ObjectId; readonly before?: number }, limit: number) => Promise<readonly HistoryLine[]>   // newest first
  // For each plugin of the area by itself: only the newest `keep` lines stay. Activities older than `before` go.
  // Decisions of a plugin in `installed` have no age; of another one all go when its newest decision is older than `before`.
  readonly prune: (rule: { readonly area: string; readonly decisions: boolean; readonly before: number; readonly keep: number; readonly installed: readonly string[] }) => Promise<void>
}
export type Started = Omit<Extract<HistoryLine, { kind: "started" }>, "kind" | "id" | "at">
export interface History {
  readonly start: (line: Started) => Effect.Effect<void, StorageFailed>
  readonly finish: (activity: string, result: { readonly code: string; readonly objects?: readonly HistoryObject[]; readonly unknownObjects?: true }) => Effect.Effect<{ readonly done: readonly Json[] }>   // never fails
  readonly decided: (line: Omit<Extract<HistoryLine, { kind: "decision" }>, "kind" | "id" | "at">) => Effect.Effect<void, StorageFailed>
  readonly activities: (filter: Parameters<PluginHistory["query"]>[0], limit: number) => Effect.Effect<readonly Activity[], StorageFailed>
}
export interface Activity { readonly started: Extract<HistoryLine, { kind: "started" }>; readonly result: string; readonly objects: readonly HistoryObject[] }  // result: "running", "unknown", "done" or a code
