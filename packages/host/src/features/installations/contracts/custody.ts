import type { Effect, Scope } from "effect"
import type { StorageFailed } from "./errors.ts"
import type { PluginKey } from "./installations.ts"

/** One owner gates selection and resources of an installation. Callbacks retain custody until settlement. */
export interface InstallationCustody {
  readonly cleanupRejected: (key: PluginKey, target: import("./selection.ts").CleanupTarget, use: (canonical: { readonly key: PluginKey; readonly target: import("./selection.ts").CleanupTarget }) => Effect.Effect<void, StorageFailed>) => Effect.Effect<void, StorageFailed>
  readonly requestCollection: (area: string) => void
  readonly collection: (area: string) => symbol | undefined
  readonly collected: (area: string, token: symbol | undefined) => void
  readonly claimStage: (key: PluginKey, input: { readonly attemptId: string; readonly set: string; readonly digest: string }) => Effect.Effect<void, StorageFailed>
  readonly manifests: <A, E, R>(area: string, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailed, R>
  readonly admission: (key: PluginKey) => symbol
  readonly retain: (key: PluginKey, set: string, digest: string) => Effect.Effect<void, StorageFailed, Scope.Scope>
  readonly holds: (area: string) => readonly { readonly key: PluginKey; readonly set: string; readonly digest: string }[]
  readonly share: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailed, R>
  readonly change: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailed, R>
}
