import type { Effect } from "effect"
import type { Grant } from "../../domain/covers.ts"

export interface PluginKey { readonly area: string; readonly plugin: string }
export interface Grants {
  readonly of: (key: PluginKey) =>
    Effect.Effect<{ readonly grants: readonly Grant[]; readonly trusted: readonly string[] }, unknown>
  readonly use: (key: PluginKey, id: string, root: string) => Effect.Effect<boolean, unknown>
}
