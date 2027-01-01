import { Effect } from "effect"
import type { PluginKey } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

/** The question owner has durably closed this claim and excluded every outstanding add. */
export const retireClaim = (env: Env, key: PluginKey, ids: readonly string[]) =>
  change(env, grantKey(key), ({ list, session }) => Effect.succeed({
    list: { ...list, added: list.added.filter((id) => !ids.includes(id)) }, session, result: undefined,
  }))
