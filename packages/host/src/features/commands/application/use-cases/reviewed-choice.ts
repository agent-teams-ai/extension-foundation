import { Clock, Effect } from "effect"
import { canonicalJson } from "@extension-foundation/core"
import { refuse, requireManage, note } from "../records/guard.ts"
import { chosen, picking } from "../../domain/choices.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ReviewAccess } from "../records/review-access.ts"
import { choiceFacts } from "./choice-facts.ts"

export function chooseReviewed<P, R, E>(wired: ChoiceWiring & Settling<P, R, E>, state: AreaState, input: { readonly preview: string; readonly choice: "use" | "restore"; readonly by: Subject; readonly access: ReviewAccess }) {
  return Effect.gen(function* () {
    const { preview, choice, by, access } = input
    if (!access.current()) {return yield* refuse(wired, "stale-review")}
    yield* requireManage(wired, state.area, by)
    const source = { area: state.area, by, ...(access.connection === undefined ? {} : { connection: access.connection }) }
    const review = state.reviews.inspect(preview, source, yield* Clock.currentTimeMillis)
    if (!review.ok) {return yield* refuse(wired, review.code)}
    const expected = review.change.choiceSnapshot
    if (review.change.action !== "choose" || expected === undefined || !review.change.choices.includes(choice) || (choice === "use" && expected.contribution === undefined)) {return yield* refuse(wired, "review-mismatch")}
    yield* note(wired, { area: state.area, plugin: expected.target.split("/").slice(0, 2).join("/"), by,
      what: choice === "restore" ? "choose none" : `choose ${expected.contribution}`, target: expected.target, objects: [] })
    const plugins = [...new Set(expected.slots.map(slot => slot.plugin))].toSorted()
    if (plugins.length === 0 || plugins.length !== expected.slots.length || plugins.length > 4) {return yield* refuse(wired, "stale-review")}
    let work = Effect.gen(function* () {
      const actual = yield* choiceFacts(wired, state, expected.target, expected.contribution)
      if (canonicalJson(actual) !== canonicalJson({ ...expected, slots: expected.slots.map(slot => ({ ...slot })) })) {return yield* refuse(wired, "stale-review")}
      const choices = yield* wired.installations.choices(state.area)
      if (choices.revision !== expected.revision || chosen(choices, expected.target) !== expected.selected) {return yield* refuse(wired, "stale-review")}
      const now = yield* Clock.currentTimeMillis
      if (!access.current()) {return yield* refuse(wired, "stale-review")}
      const claimed = state.reviews.claim(preview, { source: { ...source, plugin: review.change.plugin }, action: "choose", choice,
        facts: { ...actual, slots: actual.slots.map(slot => ({ ...slot })) } }, now)
      if (!claimed.ok) {return yield* refuse(wired, claimed.code)}
      if (claimed.replayed) {return yield* refuse(wired, "stale-review")}
      yield* wired.installations.saveChoices(state.area, picking(expected.target, choice === "use" ? expected.contribution : undefined)(choices))
    })
    for (const plugin of plugins.toReversed()) {work = wired.custody.share({ area: state.area, plugin }, work)}
    yield* work
    return yield* settle(wired, state)
  })
}
