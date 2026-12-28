import type { ReviewAccess } from "../application/records/review-access.ts"
import type { Subject } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { removalBindingChoice } from "../application/records/removal-facts.ts"
import { submitRemoval } from "../application/use-cases/submit-removal.ts"
import { removalFinisher } from "./finish-retirement.ts"
import { observeChangesIn } from "./observe-change.ts"
import type { Submissions } from "./submissions.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"

export function reviewedRemoval(wired: Wired, state: AreaState, turns: Turns, submissions: Submissions) {
  const observeChange = observeChangesIn(wired, state, turns, submissions)
  return (input: { readonly preview: string; readonly by: Subject; readonly choice: "keep" | "delete"; readonly access: ReviewAccess }) => {
  return observeChange({ ...input, action: "remove", bindingChoice: facts => removalBindingChoice(facts, input.choice) },
    accepted => submitRemoval(wired, state, { ...input, accepted, execution: removalFinisher(wired, state, turns.gate) }))
  }
}
