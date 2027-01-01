import type { Effect } from "effect"
import type { StorageFailed } from "../../installations/contracts/errors.ts"

/** Bookkeeping for one already authenticated Host root, never generation or effect authority. */
export interface RootLease { readonly identity: object;
  readonly retain: () => RootLease
  readonly release: () => void
}
export interface RootStatistics { readonly total: number; readonly plugins: readonly string[] }
export interface RootLifetime {
  /** Join already admitted retirement writers only; active leases and durable deliveries are not awaited. */
  readonly awaitRetirements: Effect.Effect<void>
  readonly snapshot: () => { readonly complete: boolean; readonly settled: boolean; readonly debts: readonly { readonly kind: string; readonly area: string; readonly root: string; readonly pending: number }[] }
  readonly open: (area: string, root: string) => Effect.Effect<RootLease, StorageFailed>
  /** Existing event reservations and restored deliveries enlist before they can run. */
  readonly hold: (area: string, root: string, count: number, change?: {
    readonly appended?: number; readonly restored?: number; readonly plugins?: readonly string[]
  }) => void
  readonly release: (area: string, root: string, count: number) => void
  readonly statistics: (area: string, root: string) => RootStatistics
  /** Only after complete event restoration under the borrowed exclusive profile owner. */
  readonly restored: (area: string, complete: boolean) => Effect.Effect<void, StorageFailed>
}
