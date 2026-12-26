import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

/** By the name of a secret, in the order of the declaration of its `sendTo`. */
export type ShownOrigins = { readonly [secret: string]: readonly string[] }

export interface PluginSettings {
  readonly read: (key: PluginKey, subject: Subject) => Effect.Effect<{ readonly [name: string]: Json }, StorageFailed | InvalidValue>   // a secret is { secret: true, name }
  /**
   * Saves only for a person. A field with `for: "everyone"` changes what all of the area read: this module does not
   * know rights, so the caller refuses such a field unless the person may manage the area (`host/manage`).
   * `shown` holds, for every secret that is entered, the origins the person saw and agreed to. A secret without them,
   * or with other ones than it would be sent to, is refused.
   */
  readonly save: (key: PluginKey, subject: Subject, values: { readonly [name: string]: Json }, shown?: ShownOrigins) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly secret: (key: PluginKey, subject: Subject, name: string) => Effect.Effect<{ readonly value: string; readonly sendTo: readonly string[] } | undefined, StorageFailed>
  readonly removeAll: (key: PluginKey, what: "secrets" | "all") => Effect.Effect<void, StorageFailed>
}
/** Implemented by the application, which keeps the values encrypted. */
export interface SecretStore { readonly put: (ref: string, value: string) => Promise<void>; readonly get: (ref: string) => Promise<string | undefined>; readonly remove: (ref: string) => Promise<void> }
