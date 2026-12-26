import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"

export interface Diagnostics {
  readonly record: (area: string, entry: {
    readonly code: string
    readonly contribution?: string
    readonly activity: string
    readonly detail?: Json
  }) => Effect.Effect<void>
}
