import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { manages, ownerName } from "../records/guard.ts"
import type { Grant, Item, Question } from "../ports/permissions.ts"
import type { Subject } from "../ports/records.ts"
import type { Deciding } from "./installed.ts"

/** The questions of a person; who manages the area sees those for managers too. */
export function readQuestions<Held extends Grant, Open extends Question, Entry, Listed extends Item>(
  deciding: Deciding<Held, Open, Entry, Listed>,
  state: AreaState,
  by: Subject,
) {
  return Effect.gen(function* () {
    const may = yield* manages(deciding, state.area, by)
    const { items, limited } = yield* deciding.permissions.questions.list(state.area)
    const own = ownerName(by)
    return { items: items.filter((question) => question.for === own || (may && question.for === "managers")), limited }
  })
}
