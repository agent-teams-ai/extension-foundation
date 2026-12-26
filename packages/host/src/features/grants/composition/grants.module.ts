import { implement } from "@get-modular/effect"
import { Effect, Semaphore } from "effect"
import type { Env } from "../application/records/records.ts"
import { addToGrants } from "../application/use-cases/add-to-grants.ts"
import { moveGrantObject } from "../application/use-cases/move-grant-object.ts"
import { readGrants } from "../application/use-cases/read-grants.ts"
import { removeAllGrants } from "../application/use-cases/remove-all-grants.ts"
import { revokeGrants } from "../application/use-cases/revoke-grants.ts"
import { trustPlugin } from "../application/use-cases/trust-plugin.ts"
import { useOnce } from "../application/use-cases/use-once.ts"
import type { Grants } from "../contracts/grants.ts"
import { failures } from "./failures.ts"
import type { GrantsPorts } from "./grants.contracts.ts"
import { grantsDeclaration } from "./grants.declaration.ts"

export type { GrantsPorts } from "./grants.contracts.ts"

// Changes run one at a time: the session grants are read, checked and set across a storage call.
function grantsOf(env: Env, lock: Semaphore.Semaphore): Grants {
  const alone = Semaphore.withPermit(lock)
  return Object.freeze({
    of: (key) => readGrants(env, key),
    add: (key, grants) => alone(addToGrants(env, key, grants)),
    use: (key, id, root) => alone(useOnce(env, key, id, root)),
    revoke: (key, ids) => alone(revokeGrants(env, key, ids)),
    trust: (key, whom, on) => alone(trustPlugin(env, key, whom, on)),
    removeAll: (key) => alone(removeAllGrants(env, key)),
    moveObject: (area, from, to) => alone(moveGrantObject(env, area, from, to)),
  } satisfies Grants)
}

export const grantsModule = implement<GrantsPorts>()(grantsDeclaration, ({ storage }) =>
  Effect.gen(function* () {
    const lock = yield* Semaphore.make(1)
    const grants = grantsOf({ storage, failures, session: new Map(), changes: 0 }, lock)
    return { instance: grants, capabilities: { "extension-foundation/host/grants": grants } }
  }),
)
