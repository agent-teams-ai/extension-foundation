import { Effect } from "effect"
import { change } from "../records/records.ts"
import type { Env } from "../records/records.ts"

/** The live path touches only records used by this actual root; recovery scans once at startup. */
export const retireRoot = (env: Env, area: string, root: string) => Effect.gen(function* () {
  const identity = JSON.stringify([area, root])
  const keys = env.roots.get(identity) ?? []
  yield* Effect.forEach(keys, (key) => change(env, key, ({ list, session }) => Effect.succeed({
    list: { ...list, grants: list.grants.filter((grant) => grant.lasts !== "once" || grant.root !== root) },
    session, result: undefined,
  })), { discard: true })
  env.roots.delete(identity)
})
