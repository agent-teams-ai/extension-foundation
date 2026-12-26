import type { Effect } from "effect"
import type { DiagnosticEntry } from "./entry.ts"

export type { DiagnosticEntry } from "./entry.ts"
export interface Diagnostics {
  readonly record: (area: string, entry: DiagnosticEntry) => Effect.Effect<void>
  readonly list: (area: string) => Effect.Effect<readonly DiagnosticEntry[]>   // last 1,000, oldest first
}
