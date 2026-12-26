import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"

export interface DiagnosticEntry {
  readonly code: string
  readonly contribution?: string
  readonly activity: string
  readonly detail?: Json
}
export interface Diagnostics {
  readonly record: (area: string, entry: DiagnosticEntry) => Effect.Effect<void>
  readonly list: (area: string) => Effect.Effect<readonly DiagnosticEntry[]>   // last 1,000, oldest first
}
