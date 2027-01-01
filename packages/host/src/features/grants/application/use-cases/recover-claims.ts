import { Effect } from "effect"
import { STORED_LIMIT } from "../../domain/grant-list.ts"
import { areaRange, call, change, grantKey } from "../records/records.ts"
import type { Env } from "../records/records.ts"

/** Startup under the exclusive question owner: old ambiguous claims remain spent, never reissued. */
export const recoverClaims = (env: Env, area: string, pending: readonly { readonly plugin: string; readonly ids: readonly string[] }[]) =>
  Effect.gen(function* () {
    const retained = new Map(pending.map(({ plugin, ids }) => [grantKey({ area, plugin }), ids]))
    const records = yield* call(env, () => env.storage.list("grants", areaRange(area)))
    const keys = [...new Set([...records.map(({ key }) => key), ...retained.keys()])]
    yield* Effect.forEach(keys, (key) => change(env, key, ({ list, session }) => {
      const added = [...new Set(retained.get(key) ?? [])]
      return added.length > STORED_LIMIT
        ? Effect.fail(env.failures.storage(new Error("unfinished claim capacity exceeded")))
        : Effect.succeed({ list: { ...list, added }, session, result: undefined })
    }), { discard: true })
  })
