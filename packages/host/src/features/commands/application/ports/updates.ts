import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure } from "./failures.ts"
import type { RetainedArchive } from "./retention.ts"
import type { PluginKey } from "./records.ts"
export interface Archive {
  readonly get: (key: PluginKey) => Effect.Effect<RetainedArchive | undefined, Failure>
  readonly saveManifest: (area: string, digest: string, manifest: Manifest) => Effect.Effect<void, Failure>
}
export interface CleanupTarget { readonly attemptId: string; readonly installationId: string; readonly data: string; readonly digest: string }
export interface StateSets {
  readonly pendingCleanup: (area: string) => Effect.Effect<readonly { readonly key: PluginKey; readonly target: CleanupTarget }[], Failure>
  readonly cleanupRejected: (key: PluginKey, target: CleanupTarget) => Effect.Effect<void, Failure>
  readonly stage: <A, E, R>(input: { readonly key: PluginKey; readonly set: string; readonly digest: string; readonly manifest: Manifest },
    use: (writer: unknown) => Effect.Effect<A, E, R>) => Effect.Effect<A, E | Failure, R>
}
