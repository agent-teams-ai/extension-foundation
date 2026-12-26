import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { flag, seen } from "../records/flag.ts"
import { note, requireManage } from "../records/guard.ts"
import type { Subject } from "../ports/records.ts"
import type { Changing, Target } from "../records/flag.ts"
import { settle } from "./settle.ts"
import type { Changed } from "./settle.ts"

const merged = (first: Changed, last: Changed): Changed => ({
  ...last,
  stopped: [...first.stopped, ...last.stopped],
  started: [...first.started, ...last.started],
})

/**
 * Off, settled, permissions, data, record: a crash never leaves what should be gone behind a removed plugin,
 * it leaves a disabled plugin whose removal is repeated. Files stay: another area may use the digest.
 * Questions go before grants: an answer in between must not give a grant that stays.
 */
export function removePlugin<Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  request: Target & { readonly data: "keep" | "delete"; readonly by: Subject },
) {
  return Effect.gen(function* () {
    const { plugin, revision, data, by } = request
    const key = { area: state.area, plugin }
    const { questions, grants, settings } = changing.permissions
    yield* requireManage(changing, state.area, by)
    yield* seen(changing, state.area, request)
    yield* note(changing, { area: state.area, plugin, by, what: `remove ${data}`, objects: [] })
    const saved = yield* flag(changing, state, { plugin, revision, enabled: false })
    const first = yield* settle(changing, state)
    yield* questions.removeAll(key)
    yield* grants.removeAll(key)
    yield* settings.removeAll(key, "secrets")
    if (data === "delete") {
      yield* settings.removeAll(key, "all")
      yield* changing.data.removeAll(key)
    }
    yield* changing.installations.remove(key, saved.revision)
    return merged(first, yield* settle(changing, state))
  })
}
