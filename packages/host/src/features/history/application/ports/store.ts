import type { Line } from "../../domain/lines.ts"

export interface Filter {
  readonly area: string
  readonly plugin?: string
  readonly object?: { readonly type: string; readonly id: readonly string[] }
  readonly before?: number
  readonly cursor?: Cursor
}
export interface Cursor {
  readonly scope: string
  readonly at: number
  readonly id: string
}
export interface Scan {
  readonly lines: readonly Line[]
  readonly next?: Cursor
  readonly partial: boolean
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
  /** Scan at most `limit` starts in (at, activity ID) descending order; join their finishes before filtering. */
  readonly scan: (filter: Filter, limit: number) => Promise<Scan>
  readonly prune: (rule: PruneRule) => Promise<void>
}
