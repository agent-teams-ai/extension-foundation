import { recoverClaims } from "../application/use-cases/recover-claims.ts"
import { implement } from "@get-modular/effect"
import { Effect, Semaphore } from "effect"
import { changesOf } from "./changes.ts"
import { writerOf } from "./writer.ts"
import { areaRange, grantKey } from "../application/records/records.ts"
import type { Env } from "../application/records/records.ts"
import { addToGrants } from "../application/use-cases/add-to-grants.ts"
import { moveGrantObject } from "../application/use-cases/move-grant-object.ts"
import { readGrants } from "../application/use-cases/read-grants.ts"
import { removeAllGrants } from "../application/use-cases/remove-all-grants.ts"
import { revokeGrants } from "../application/use-cases/revoke-grants.ts"
import { trustPlugin } from "../application/use-cases/trust-plugin.ts"
import { useOnce } from "../application/use-cases/use-once.ts"
import { retireClaim } from "../application/use-cases/retire-claim.ts"
import { retireRoot } from "../application/use-cases/retire-root.ts"
import { retireRoots } from "../application/use-cases/retire-roots.ts"
import type { Grants } from "../contracts/grants.ts"
import { failures } from "./failures.ts"
import type { GrantsPorts } from "./grants.contracts.ts"
import { grantsDeclaration } from "./grants.declaration.ts"

export type { GrantsPorts } from "./grants.contracts.ts"

// Changes run one at a time: the session grants are read, checked and set across a storage call.
function grantsOf(env: Env, lock: Semaphore.Semaphore): Grants {
  const changes = changesOf("grants")
  const writer = writerOf(env, lock, changes)
  const written = <A, E>(area: string, work: Effect.Effect<A, E>, key?: string) => {
    const range = areaRange(area)
    return writer.written(area, key === undefined ? (value) => value >= range.from && value < range.to : (value) => value === key, work)
  }
  const retiring = <A, E>(key: { readonly area: string; readonly plugin: string }, work: Effect.Effect<A, E>) =>
    writer.retiring(grantKey(key), work)
  return Object.freeze({
    changes: changes.watch,
    revocation: (key) => writer.revocation(grantKey(key)),
    authority: (key, root) => {
      const name = grantKey(key)
      const token = writer.authority(name)
      if (token === undefined) {return undefined}
      const use = (id: string) => root === undefined ? Effect.succeed(false) : written(key.area, Effect.gen(function* () {
        if (!token.current()) {return false}
        const allowed = yield* useOnce(env, key, id, root)
        // Wait for the exact physical write before advancing this proof, under the same writer permit.
        yield* writer.settleKey(name)
        return allowed && token.advance()
      }), name)
      return Object.freeze(Object.assign(token.current, { use }))
    },
    of: (key) => readGrants(env, key),
    add: (key, grants, origin) => written(key.area, addToGrants(env, key, grants, origin), grantKey(key)),
    use: (key, id, root) => written(key.area, useOnce(env, key, id, root), grantKey(key)),
    recoverClaims: (area, pending, owner) => owner.length === 0
      ? Effect.fail(env.failures.storage(new Error("exclusive profile owner is required")))
      : written(area, recoverClaims(env, area, pending)),
    retireClaim: (key, ids) => written(key.area, retireClaim(env, key, ids), grantKey(key)),
    retireRoot: (area, root) => Effect.suspend(() => {
      const keys = env.roots.get(JSON.stringify([area, root]))
      return keys === undefined ? Effect.void : writer.written(area, (key) => keys.has(key), retireRoot(env, area, root))
    }),
    recoverRoots: (area, pending, owner) => owner.length === 0
      ? Effect.fail(env.failures.storage(new Error("exclusive profile owner is required")))
      : written(area, retireRoots(env, area, (root) => !pending.includes(root))),
    revoke: (key, ids) => written(key.area, retiring(key, revokeGrants(env, key, ids)), grantKey(key)),
    trust: (key, whom, on) => written(key.area, on ? trustPlugin(env, key, whom, on) : retiring(key, trustPlugin(env, key, whom, on)), grantKey(key)),
    removeAll: (key) => written(key.area, retiring(key, removeAllGrants(env, key)), grantKey(key)),
    moveObject: (area, from, to) => written(area, moveGrantObject(env, area, from, to)),
  } satisfies Grants)
}

export const grantsModule = implement<GrantsPorts>()(grantsDeclaration, ({ storage }) =>
  Effect.gen(function* () {
    const lock = yield* Semaphore.make(1)
    const grants = grantsOf({ storage, failures, writes: 0, session: new Map(), changes: 0, roots: new Map(),
      writing: { pending: new Map(), failed: new Map(), revoking: new Set(), invalidated: () => { throw new Error("writer not initialized") }, changed: () => { throw new Error("writer not initialized") } },
    }, lock)
    return { instance: grants, capabilities: { "extension-foundation/host/grants": grants } }
  }),
)
