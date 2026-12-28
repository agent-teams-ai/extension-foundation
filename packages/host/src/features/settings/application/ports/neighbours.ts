import type { Manifest } from "@extension-foundation/core"
import type { Cause, Effect } from "effect"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
  readonly installationId?: string
  readonly installationRevision?: number
}
export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export type StorageFailure = Cause.YieldableError & { readonly _tag: "StorageFailed"; readonly cause: unknown }
export type ValueFailure = Cause.YieldableError & {
  readonly _tag: "InvalidValue"
  readonly target: string
  readonly problems: readonly string[]
}
export interface ReuseArchive {
  readonly get: (key: PluginKey) => Effect.Effect<{ readonly installationId: string; readonly revision: number; readonly digest: string; readonly data: string; readonly deleting?: unknown } | undefined, StorageFailure>
}
export interface Installations {
  readonly observe: (key: PluginKey) => Effect.Effect<{
    readonly installation?: { readonly installationId: string }
    readonly pending?: { readonly stageClaimed?: true; readonly installationId: string; readonly binding: { readonly operation: string; readonly action: string; readonly choice: string }; readonly selection?: { readonly installationId: string; readonly digest: string } }
  }, StorageFailure>
  readonly get: (key: PluginKey) => Effect.Effect<{ readonly digest: string; readonly installationId?: string; readonly revision?: number; readonly pending?: { readonly binding: { readonly action: string } } } | undefined, StorageFailure>
  readonly manifest: (area: string, digest: string) => Effect.Effect<Manifest, Cause.YieldableError>
}
/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => StorageFailure
  readonly value: (target: string, problems: readonly string[]) => ValueFailure
}
