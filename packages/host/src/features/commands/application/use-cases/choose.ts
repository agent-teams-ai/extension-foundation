import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { note, requireManage } from "../records/guard.ts"
import type { Guarding } from "../records/guard.ts"
import type { Choices, Subject } from "../ports/records.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"

export interface Choice {
  readonly by: Subject
  readonly target: string
  /** What the history says about the choice. */
  readonly what: string
  readonly change: (choices: Choices) => Choices
}

/** Stores the changed choices and settles. */
export function choose<Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry> & Guarding,
  state: AreaState,
  { by, target, what, change }: Choice,
) {
  return Effect.gen(function* () {
    yield* requireManage(settling, state.area, by)
    // The first two segments of a target name its owner.
    const plugin = target.split("/").slice(0, 2).join("/")
    yield* note(settling, { area: state.area, plugin, by, what, target, objects: [] })
    const current = yield* settling.installations.choices(state.area)
    yield* settling.installations.saveChoices(state.area, change(current))
    return yield* settle(settling, state)
  })
}
