import type { Json } from "@extension-foundation/core"

export interface DiagnosticEntry {
  readonly code: string
  readonly contribution?: string
  readonly activity: string
  readonly detail?: Json
}
