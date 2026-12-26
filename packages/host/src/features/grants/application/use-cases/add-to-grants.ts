import { Effect } from "effect"
import { addGrants, STORED_LIMIT } from "../../domain/grant-list.ts"
import type { PluginKey, StoredGrant } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const addToGrants = (env: Env, key: PluginKey, grants: readonly StoredGrant[]) =>
  change(env, grantKey(key), ({ list, session }) => {
    const next = addGrants({ stored: list.grants, session, added: list.added }, grants)
    return next.stored.length > STORED_LIMIT && next.stored.length > list.grants.length
      ? Effect.fail(env.failures.value("grants", ["too many grants"]))
      : Effect.succeed({ list: { ...list, grants: next.stored, added: next.added }, session: next.session, result: undefined })
  })
