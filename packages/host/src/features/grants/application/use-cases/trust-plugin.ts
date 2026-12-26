import { Effect } from "effect"
import type { PluginKey } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const trustPlugin = (env: Env, key: PluginKey, whom: string, on: boolean) =>
  change(env, grantKey(key), ({ list, session }) => {
    const others = list.trusted.filter((value) => value !== whom)
    const trusted = on ? (list.trusted.includes(whom) ? list.trusted : [...others, whom]) : others
    return Effect.succeed({ list: { ...list, trusted }, session, result: undefined })
  })
