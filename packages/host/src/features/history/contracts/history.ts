import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { StorageFailed } from "../../installations/contracts/errors.ts"
import type { HistoryLine, HistoryObject, PluginHistory } from "./lines.ts"

export type { HistoryLine, HistoryObject, PluginHistory } from "./lines.ts"

export type Started = Omit<Extract<HistoryLine, { kind: "started" }>, "kind" | "id" | "at">
export interface History {
  readonly start: (line: Started) => Effect.Effect<void, StorageFailed>
  readonly finish: (activity: string, result: { readonly code: string; readonly objects?: readonly HistoryObject[]; readonly unknownObjects?: true }) => Effect.Effect<{ readonly done: readonly Json[] }>   // never fails
  readonly decided: (line: Omit<Extract<HistoryLine, { kind: "decision" }>, "kind" | "id" | "at">) => Effect.Effect<void, StorageFailed>
  readonly activities: (filter: Parameters<PluginHistory["query"]>[0], limit: number) => Effect.Effect<readonly Activity[], StorageFailed>
}
export interface Activity { readonly started: Extract<HistoryLine, { kind: "started" }>; readonly result: string; readonly objects: readonly HistoryObject[] }  // result: "running", "unknown", "done" or a code
