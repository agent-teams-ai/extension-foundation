import { Effect } from "effect"
import { canonicalJson } from "@extension-foundation/core"
import { refuse, requireManage, note } from "../records/guard.ts"
import { picking } from "../../domain/choices.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ReviewAccess } from "../../contracts/review-access.ts"
import type { ChoiceSnapshot } from "../../contracts/commands.ts"

import { choiceFacts } from "./choice-facts.ts"

export function chooseReviewed<P, R, E>(wired: ChoiceWiring & Settling<P, R, E>, state: AreaState, expected: ChoiceSnapshot, by: Subject, access: ReviewAccess) {
  return Effect.gen(function* () {
    yield* requireManage(wired, state.area, by)
    yield* note(wired, { area: state.area, plugin: expected.target.split("/").slice(0, 2).join("/"), by,
      what: expected.contribution === undefined ? "choose none" : `choose ${expected.contribution}`, target: expected.target, objects: [] })
    const plugins = [...new Set(expected.slots.map(slot => slot.plugin))].sort()
    if (plugins.length === 0 || plugins.length !== expected.slots.length || plugins.length > 3) return yield* refuse(wired, "stale-review")
    let work = Effect.gen(function* () {
      const actual = yield* choiceFacts(wired, state, expected.target, expected.contribution)
      if (canonicalJson(actual) !== canonicalJson({ ...expected, slots: expected.slots.map(slot => ({ ...slot })) })) return yield* refuse(wired, "stale-review")
      const choices = yield* wired.installations.choices(state.area)
      if (choices.revision !== expected.revision || choices.picked[expected.target] !== expected.selected) return yield* refuse(wired, "stale-review")
      if (!access.current()) return yield* refuse(wired, "stale-review")
      yield* wired.installations.saveChoices(state.area, picking(expected.target, expected.contribution)(choices))
    })
    for (const plugin of plugins.toReversed()) work = wired.custody.share({ area: state.area, plugin }, work)
    yield* work
    return yield* settle(wired, state)
  })
}
