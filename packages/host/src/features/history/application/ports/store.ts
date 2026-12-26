import type { Line } from "../../domain/lines.ts"

export interface Filter {
  readonly area: string
  readonly plugin?: string
  readonly object?: { readonly type: string; readonly id: readonly string[] }
  readonly before?: number
}
export interface PruneRule {
  readonly area: string
  readonly decisions: boolean
  readonly before: number
  readonly keep: number
  readonly installed: readonly string[]
}
/** The lines, kept by the application. */
export interface HistoryStore {
  readonly append: (line: Line) => Promise<void>
  readonly query: (filter: Filter, limit: number) => Promise<readonly Line[]>
  readonly prune: (rule: PruneRule) => Promise<void>
}
