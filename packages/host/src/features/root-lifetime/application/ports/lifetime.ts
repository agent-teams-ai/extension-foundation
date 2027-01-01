import type { Effect } from "effect"

export interface Lease { readonly identity: object; readonly retain: () => Lease; readonly release: () => void }
export interface Grants<Failure> {
  readonly retireRoot: (area: string, root: string) => Effect.Effect<void, Failure>
  readonly recoverRoots: (area: string, pending: readonly string[], owner: string) => Effect.Effect<void, Failure>
}
export interface Session<Failure> {
  /** Borrowed from installations; acquisition and release remain with that owner. */
  readonly exclusiveOwner: Effect.Effect<string, Failure>
}
