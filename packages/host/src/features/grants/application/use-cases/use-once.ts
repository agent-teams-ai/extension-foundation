import { Effect } from "effect"
import { useGrant } from "../../domain/grant-list.ts"
import type { PluginKey } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const useOnce = (env: Env, key: PluginKey, id: string, root: string) =>
  change(env, grantKey(key), ({ list, session }) => {
    const next = useGrant(list.grants, id, root)
    return Effect.succeed({ list: { ...list, grants: next.stored }, session, result: next.allowed })
  })
