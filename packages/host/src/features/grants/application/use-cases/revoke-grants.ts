import { Effect } from "effect"
import type { PluginKey, StoredGrant } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const revokeGrants = (env: Env, key: PluginKey, ids: readonly string[]) =>
  change(env, grantKey(key), ({ list, session }) => {
    const kept = (values: readonly StoredGrant[]) => values.filter(({ id }) => !ids.includes(id))
    return Effect.succeed({ list: { ...list, grants: kept(list.grants) }, session: kept(session), result: undefined })
  })
