import { Effect } from "effect"
import type { PluginKey } from "../ports/grant.ts"
import { grantKey, readHeld } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const readGrants = (env: Env, key: PluginKey) =>
  Effect.map(readHeld(env, grantKey(key)), ({ record, list, session }) =>
    Object.freeze({
      revision: (record?.revision ?? 0) + env.changes,
      grants: Object.freeze([...list.grants, ...session]),
      trusted: Object.freeze([...list.trusted]),
    }),
  )
