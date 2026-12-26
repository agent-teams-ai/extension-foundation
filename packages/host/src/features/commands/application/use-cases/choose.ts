import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Choices } from "../ports/records.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"

/** Stores the changed choices and settles. */
export function choose<Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
  change: (choices: Choices) => Choices,
) {
  return Effect.gen(function* () {
    const current = yield* settling.installations.choices(state.area)
    yield* settling.installations.saveChoices(state.area, change(current))
    return yield* settle(settling, state)
  })
}
