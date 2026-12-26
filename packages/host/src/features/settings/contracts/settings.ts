import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface PluginSettings {
  readonly read: (key: PluginKey, subject: Subject) => Effect.Effect<{ readonly [name: string]: Json }, StorageFailed | InvalidValue>   // a secret is { secret: true, name }
  readonly save: (key: PluginKey, subject: Subject, values: { readonly [name: string]: Json }) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly secret: (key: PluginKey, subject: Subject, name: string) => Effect.Effect<{ readonly value: string; readonly sendTo: readonly string[] } | undefined, StorageFailed>
  readonly removeAll: (key: PluginKey, what: "secrets" | "all") => Effect.Effect<void, StorageFailed>
}
/** Implemented by the application, which keeps the values encrypted. */
export interface SecretStore { readonly put: (ref: string, value: string) => Promise<void>; readonly get: (ref: string) => Promise<string | undefined>; readonly remove: (ref: string) => Promise<void> }
