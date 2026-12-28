import { Effect } from "effect"
import { areaRange, call, change, rememberRoot } from "../records/records.ts"
import type { Env } from "../records/records.ts"

/** Removal needs actual root settlement, or complete restoration under an exclusive successor owner. */
export const retireRoots = (env: Env, area: string, retired: (root: string) => boolean) =>
  Effect.gen(function* () {
    const records = yield* call(env, () => env.storage.list("grants", areaRange(area)))
    yield* Effect.forEach(records, ({ key }) => change(env, key, ({ list, session }) => {
      const grants = list.grants.filter((grant) => grant.lasts !== "once" || grant.root === undefined || !retired(grant.root))
      for (const grant of grants) {
        if (grant.lasts === "once" && grant.root !== undefined) {rememberRoot(env, area, grant.root, key)}
      }
      return Effect.succeed({ list: { ...list, grants }, session, result: undefined })
    }), { discard: true })
  })
