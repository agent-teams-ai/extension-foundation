import type { Json, Manifest } from "@extension-foundation/core"
import type { PluginKey } from "./installation.ts"

export interface StateRecord {
  readonly state: string; readonly owner: string; readonly item: string; readonly value: Json
  readonly activity: string; readonly madeFrom?: string
}
export interface StageRequest {
  readonly key: PluginKey; readonly set: string; readonly manifest: Manifest; readonly digest: string
}

/** A borrowed canonical owner observation, usable only while its callback remains active. */
export interface RejectedCleanupWitness {
  readonly key: import("./installation.ts").PluginKey
  readonly target: import("./installation.ts").CleanupTarget
  readonly check: import("effect").Effect.Effect<void, import("./failures.ts").StorageFailure>
}
