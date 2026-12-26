import { Effect } from "effect"
import { moveGrants } from "../../domain/grant-list.ts"
import type { GrantObject } from "../ports/grant.ts"
import { areaRange, call, change } from "../records/records.ts"
import type { Env } from "../records/records.ts"

export const moveGrantObject = (env: Env, area: string, from: GrantObject, to: GrantObject | undefined) =>
  Effect.gen(function* () {
    const stored = yield* call(env, () => env.storage.list("grants", areaRange(area)))
    const { from: low, to: high } = areaRange(area)
    const session = [...env.session.keys()].filter((key) => key >= low && key < high)
    const keys = new Set([...stored.map(({ key }) => key), ...session])
    yield* Effect.forEach(
      keys,
      (key) =>
        change(env, key, ({ list, session: held }) =>
          Effect.succeed({
            list: { ...list, grants: moveGrants(list.grants, from, to) },
            session: moveGrants(held, from, to),
            result: undefined,
          }),
        ),
      { discard: true },
    )
  })
