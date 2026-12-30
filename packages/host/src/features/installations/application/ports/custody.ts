import type { Effect, Scope } from "effect"
import type { StorageFailure } from "./failures.ts"
import type { PluginKey } from "./installation.ts"

export interface InstallationCustody {
  readonly cleanupRejected: (key: PluginKey, target: import("../ports/installation.ts").CleanupTarget, use: (canonical: { readonly key: PluginKey; readonly target: import("../ports/installation.ts").CleanupTarget }) => Effect.Effect<void, StorageFailure>) => Effect.Effect<void, StorageFailure>
  readonly requestCollection: (area: string) => void
  readonly collection: (area: string) => symbol | undefined
  readonly collected: (area: string, token: symbol | undefined) => void
  readonly claimStage: (key: PluginKey, input: { readonly attemptId: string; readonly set: string; readonly digest: string }) => Effect.Effect<void, StorageFailure>
  readonly manifests: <A, E, R>(area: string, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
  readonly admission: (key: PluginKey) => symbol
  readonly retain: (key: PluginKey, set: string, digest: string) => Effect.Effect<void, StorageFailure, Scope.Scope>
  readonly holds: (area: string) => readonly { readonly key: PluginKey; readonly set: string; readonly digest: string }[]
  readonly share: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
  readonly change: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
}
