import type { Manifest } from "@extension-foundation/core"
import type { Cause, Effect } from "effect"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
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
export interface Installations {
  readonly get: (key: PluginKey) => Effect.Effect<{ readonly digest: string } | undefined, StorageFailure>
  readonly manifest: (area: string, digest: string) => Effect.Effect<Manifest, Cause.YieldableError>
}
/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly storage: (cause: unknown) => StorageFailure
  readonly value: (target: string, problems: readonly string[]) => ValueFailure
}
