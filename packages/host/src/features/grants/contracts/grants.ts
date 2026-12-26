import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface Grant {
  readonly id: string; readonly contribution: string; readonly target: string; readonly object: ObjectId | "every"
  readonly for: string                                 // "everyone", or a person written "person:<id>"
  readonly answer: "yes" | "no"; readonly lasts: "once" | "session" | "always"
  readonly limit?: Json; readonly reads?: readonly string[]; readonly sends?: readonly string[]     // consent to every pair of the two lists
  readonly input?: string; readonly root?: string      // only "once": digest of the input; the root activity that used it
  readonly takesPart?: true                            // consent to take part in `target`, not to call it
  readonly by: Subject; readonly at: number
}
export interface PluginGrants { readonly revision: number; readonly grants: readonly Grant[]; readonly trusted: readonly string[] }   // trusted: values of `for`
export interface Grants {
  readonly of: (key: PluginKey) => Effect.Effect<PluginGrants, StorageFailed>
  readonly add: (key: PluginKey, grants: readonly Grant[]) => Effect.Effect<void, StorageFailed | InvalidValue>      // the same id twice: no change
  readonly use: (key: PluginKey, id: string, root: string) => Effect.Effect<boolean, StorageFailed>                  // "once": true for the first root and for the same root again
  readonly revoke: (key: PluginKey, ids: readonly string[]) => Effect.Effect<void, StorageFailed>
  readonly trust: (key: PluginKey, whom: string, on: boolean) => Effect.Effect<void, StorageFailed>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, StorageFailed>
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, StorageFailed>   // undefined: removed
}
