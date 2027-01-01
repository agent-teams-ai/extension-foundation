import { Effect } from "effect"
import { addGrants, STORED_LIMIT } from "../../domain/grant-list.ts"
import type { PluginKey, StoredGrant } from "../ports/grant.ts"
import { change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const addToGrants = (env: Env, key: PluginKey, grants: readonly StoredGrant[], origin: "claim" | "direct") =>
  change(env, grantKey(key), ({ list, session }) => {
    const next = addGrants({ stored: list.grants, session, added: list.added }, grants, origin === "claim")
    const pressured = next.stored.length > STORED_LIMIT || next.session.length > STORED_LIMIT || next.added.length > STORED_LIMIT
    const grows = next.stored.length > list.grants.length || next.session.length > session.length || next.added.length > list.added.length
    return pressured && grows
      ? Effect.fail(env.failures.value("grants", ["grant capacity: root and claim retirement is required"]))
      : Effect.succeed({ list: { ...list, grants: next.stored, added: next.added }, session: next.session, result: undefined })
  })
