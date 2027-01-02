import { Effect } from "effect"
import { useGrant } from "../../domain/grant-list.ts"
import type { PluginKey } from "../ports/grant.ts"
import { change, grantKey, rememberRoot } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const useOnce = (env: Env, key: PluginKey, id: string, root: string) =>
  Effect.suspend(() => {
    // Register before the writer can outlive its observer. Retirement waits for its actual settlement.
    rememberRoot(env, key.area, root, grantKey(key))
    return change(env, grantKey(key), ({ list, session }) => {
    const next = useGrant(list.grants, id, root)
    return Effect.succeed({
      list: { ...list, grants: next.stored }, session, result: next.allowed,
      ...(next.allowed ? { confirm: true as const } : {}),
    })
    })
  })
