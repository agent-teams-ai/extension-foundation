import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { flag } from "../records/flag.ts"
import type { Changing, Target } from "../records/flag.ts"
import { settle } from "./settle.ts"
import type { Changed } from "./settle.ts"

const merged = (first: Changed, last: Changed): Changed => ({
  ...last,
  stopped: [...first.stopped, ...last.stopped],
  started: [...first.started, ...last.started],
})

/**
 * Off, settled, data, record: a crash never leaves data that should be gone behind a removed plugin,
 * it leaves a disabled plugin whose removal is repeated. Files stay: another area may use the digest.
 */
export function removePlugin<Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  request: Target & { readonly data: "keep" | "delete" },
) {
  return Effect.gen(function* () {
    const { plugin, revision, data } = request
    const key = { area: state.area, plugin }
    const saved = yield* flag(changing, state, { plugin, revision, enabled: false })
    const first = yield* settle(changing, state)
    if (data === "delete") {
      yield* changing.data.removeAll(key)
    }
    yield* changing.installations.remove(key, saved.revision)
    return merged(first, yield* settle(changing, state))
  })
}
