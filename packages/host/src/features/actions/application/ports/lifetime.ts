import type { Effect } from "effect"
export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface RootLifetime {
  /** Join already admitted retirement writers only; active leases and durable deliveries are not awaited. */
  readonly awaitRetirements: Effect.Effect<void>
  readonly snapshot: () => { readonly complete: boolean; readonly settled: boolean; readonly debts: readonly { readonly kind: string; readonly area: string; readonly root: string; readonly pending: number }[] }
  readonly open: (area: string, root: string) => Effect.Effect<RootLease, unknown>
  readonly hold: (area: string, root: string, count: number, change?: { readonly appended?: number; readonly restored?: number; readonly plugins?: readonly string[] }) => void
  readonly release: (area: string, root: string, count: number) => void
  readonly statistics: (area: string, root: string) => { readonly total: number; readonly plugins: readonly string[] }
  readonly restored: (area: string, complete: boolean) => Effect.Effect<void, unknown>
}
