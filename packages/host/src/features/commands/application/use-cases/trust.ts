import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { note, ownerName, refuse, requireManage, requirePerson } from "../records/guard.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

export function trust(
  deciding: Deciding,
  state: AreaState,
  change: { readonly plugin: string; readonly on: boolean; readonly by: Subject; readonly everyone: boolean },
) {
  return Effect.gen(function* () {
    const { plugin, on, by, everyone } = change
    yield* requirePerson(deciding, by)
    const key = yield* installed(deciding, state.area, plugin)
    if (everyone) {
      yield* requireManage(deciding, state.area, by)
    }
    if (typeof on !== "boolean") {
      return yield* refuse(deciding, "bad-value")
    }
    const whom = everyone ? "everyone" : ownerName(by)
    const what = `trust ${on ? "on" : "off"} ${everyone ? "everyone" : "own"}`
    yield* note(deciding, { area: state.area, plugin, by, what, objects: [] })
    yield* deciding.permissions.grants.trust(key, whom, on)
  })
}
