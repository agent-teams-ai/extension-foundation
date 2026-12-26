import type { Cause, Effect } from "effect"

export interface Installed {
  readonly list: (area: string) => Effect.Effect<{
    readonly items: readonly { readonly key: { readonly plugin: string } }[]
    readonly broken: readonly string[]
  }, unknown>
}
export interface Diagnostics {
  readonly record: (area: string, entry: { readonly code: string; readonly activity: string }) => Effect.Effect<void>
}
export type StorageFailure = Cause.YieldableError & { readonly _tag: "StorageFailed"; readonly cause: unknown }
/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => StorageFailure
}
