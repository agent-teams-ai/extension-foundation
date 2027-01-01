import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Subject } from "../../domain/covers.ts"
import type { PluginKey } from "./grants.ts"

export interface PluginSettings {
  readonly read: (key: PluginKey & { readonly installationId: string }, subject: Subject) => Effect.Effect<{ readonly [name: string]: Json }, unknown>
}
