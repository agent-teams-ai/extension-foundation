import type { Effect, Scope } from "effect"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Grant } from "./grant.ts"

export type { Grant } from "./grant.ts"

export interface PluginGrants { readonly revision: number; readonly grants: readonly Grant[]; readonly trusted: readonly string[] }   // trusted: values of `for`
/** Opaque, Host-private proof for this plugin and root. */
export type GrantAuthority = (() => boolean) & { readonly use: (id: string) => Effect.Effect<boolean, StorageFailed> }
export interface Grants {
  /** Ephemeral stamp for explicit authority retirement in this plugin scope. Granting never rewinds it. */
  readonly revocation: (key: PluginKey) => number
  /** A sticky authority snapshot; absent during retirement. */
  readonly authority: (key: PluginKey, root?: string) => GrantAuthority | undefined
  readonly changes: (area: string, listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly of: (key: PluginKey) => Effect.Effect<PluginGrants, StorageFailed>
  readonly add: (key: PluginKey, grants: readonly Grant[], origin: "claim" | "direct") => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly use: (key: PluginKey, id: string, root: string) => Effect.Effect<boolean, StorageFailed>                  // "once": true for the first root and for the same root again
  readonly recoverClaims: (area: string, pending: readonly { readonly plugin: string; readonly ids: readonly string[] }[], exclusiveOwner: string) => Effect.Effect<void, StorageFailed>
  readonly retireClaim: (key: PluginKey, ids: readonly string[]) => Effect.Effect<void, StorageFailed>
  readonly retireRoot: (area: string, root: string) => Effect.Effect<void, StorageFailed>
  readonly recoverRoots: (area: string, pending: readonly string[], exclusiveOwner: string) => Effect.Effect<void, StorageFailed>
  readonly revoke: (key: PluginKey, ids: readonly string[]) => Effect.Effect<void, StorageFailed>
  readonly trust: (key: PluginKey, whom: string, on: boolean) => Effect.Effect<void, StorageFailed>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, StorageFailed>
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, StorageFailed>   // undefined: removed
}
