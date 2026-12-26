import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { flag, seen } from "../records/flag.ts"
import { note, noteIfPossible, requireManage } from "../records/guard.ts"
import type { Subject } from "../ports/records.ts"
import type { Changing, Target } from "../records/flag.ts"
import { settle } from "./settle.ts"

export function setEnabled<Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  change: Target & { readonly enabled: boolean; readonly by: Subject },
) {
  return Effect.gen(function* () {
    const { plugin, enabled, by } = change
    yield* requireManage(changing, state.area, by)
    yield* seen(changing, state.area, change)
    const line = { area: state.area, plugin, by, what: enabled ? "enable" : "disable", objects: [] }
    // Switching off always works.
    yield* enabled ? note(changing, line) : noteIfPossible(changing, line)
    yield* flag(changing, state, change)
    return yield* settle(changing, state)
  })
}
