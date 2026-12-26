import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { ownerName, requireManage, requirePerson } from "../records/guard.ts"
import type { Given } from "../ports/permissions.ts"
import type { Deciding } from "./installed.ts"

export function answer(deciding: Deciding, state: AreaState, given: Given) {
  return Effect.gen(function* () {
    const { by, id, everyone } = given
    yield* requirePerson(deciding, by)
    const { questions } = deciding.permissions
    const asked = (yield* questions.list(state.area)).items.find((question) => question.id === id)
    // Someone else's question and an answer for everyone are for who manages the area. A question that is gone is
    // told by `answer` itself.
    if (everyone === true || (asked !== undefined && asked.for !== ownerName(by))) {
      yield* requireManage(deciding, state.area, by)
    }
    yield* questions.answer(state.area, given)
  })
}
