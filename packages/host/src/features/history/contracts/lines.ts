// What the application sees of the history; nothing here needs Effect.
import type { EffectKind } from "@extension-foundation/core"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Caller, Subject } from "../../installations/contracts/subject.ts"

export interface HistoryObject { readonly type: string; readonly id: readonly string[]; readonly revision?: string }
export interface ActivityCursor { readonly scope: string; readonly at: number; readonly id: string }
export interface ActivityFilter {
  readonly area: string
  readonly plugin?: string
  readonly object?: ObjectId
  readonly before?: number
  readonly cursor?: ActivityCursor
}
export interface ActivityPage {
  readonly activities: readonly Activity[]
  /** Continue even when activities is empty. A late finish is visible on a fresh query. */
  readonly next?: ActivityCursor
  readonly partial: boolean
}
export type HistoryLine =
  | { readonly kind: "started"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string; readonly outer?: string; readonly root: string; readonly subject: Subject; readonly caller?: Caller; readonly target: string; readonly effect: EffectKind; readonly objects: readonly HistoryObject[] }
  | { readonly kind: "finished"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string; readonly plugin?: string; readonly result: string; readonly objects: readonly HistoryObject[]; readonly unknownObjects?: true }
  | { readonly kind: "decision"; readonly id: string; readonly area: string; readonly at: number; readonly plugin: string; readonly by: Subject; readonly what: string; readonly target?: string; readonly objects: readonly HistoryObject[] }
/** Implemented by the application. */
export interface PluginHistory {
  readonly append: (line: HistoryLine) => Promise<void>            // the same id twice is one line
  readonly query: (filter: { readonly area: string; readonly plugin?: string; readonly object?: ObjectId; readonly before?: number }, limit: number) => Promise<readonly HistoryLine[]>   // newest first
  /** At most `limit` starts, exclusively after cursor; finishes join by activity, decisions are separate. */
  readonly scan: (filter: ActivityFilter, limit: number) => Promise<{ readonly lines: readonly HistoryLine[]; readonly next?: ActivityCursor; readonly partial: boolean }>
  // For each plugin of the area by itself: only the newest `keep` lines stay. Activities older than `before` go.
  // Decisions of a plugin in `installed` have no age; of another one all go when its newest decision is older than `before`.
  readonly prune: (rule: { readonly area: string; readonly decisions: boolean; readonly before: number; readonly keep: number; readonly installed: readonly string[] }) => Promise<void>
}
export interface Activity { readonly started: Extract<HistoryLine, { kind: "started" }>; readonly result: string; readonly objects: readonly HistoryObject[] }  // result: "running", "unknown", "done" or a code
