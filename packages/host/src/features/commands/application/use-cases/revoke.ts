import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { noteIfPossible, ownerName, requireManage, requirePerson } from "../records/guard.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

export function revoke(
  deciding: Deciding,
  state: AreaState,
  { plugin, ids, by }: { readonly plugin: string; readonly ids: readonly string[]; readonly by: Subject },
) {
  return Effect.gen(function* () {
    yield* requirePerson(deciding, by)
    const key = yield* installed(deciding, state.area, plugin)
    const held = yield* deciding.permissions.grants.of(key)
    if (held.grants.some((grant) => ids.includes(grant.id) && grant.for !== ownerName(by))) {
      yield* requireManage(deciding, state.area, by)
    }
    yield* noteIfPossible(deciding, { area: state.area, plugin, by, what: `revoke ${ids.join(",")}`, objects: [] })
    yield* deciding.permissions.grants.revoke(key, ids)
  })
}
