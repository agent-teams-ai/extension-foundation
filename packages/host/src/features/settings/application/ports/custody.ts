import type { Effect } from "effect"
import type { PluginKey, StorageFailure } from "./neighbours.ts"
export interface Custody {
  readonly share: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
  readonly change: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
}
