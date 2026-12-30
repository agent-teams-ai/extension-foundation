import { Effect } from "effect"
import { refuse, requireManage } from "../records/guard.ts"
import { choiceFacts } from "./choice-facts.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ReviewAccess } from "../../contracts/review-access.ts"

export const inspectChoice = (wired: ChoiceWiring, state: AreaState, target: string, contribution: string | undefined, by: Subject, access: ReviewAccess) =>
  Effect.gen(function* () {
    yield* requireManage(wired, state.area, by)
    const facts = yield* choiceFacts(wired, state, target, contribution)
    if (!access.current()) return yield* refuse(wired, "stale-review")
    return facts
  })

