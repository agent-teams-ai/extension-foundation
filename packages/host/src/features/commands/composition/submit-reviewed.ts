import type { ReviewAccess } from "../application/records/review-access.ts"
import type { Subject } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { submitInstall } from "../application/use-cases/submit-install.ts"
import { settle } from "../application/use-cases/settle.ts"
import type { Turns } from "./gate.ts"
import type { Submissions } from "./submissions.ts"
import type { Wired } from "./wiring.ts"
import { observeChangesIn } from "./observe-change.ts"
import { installationChoice } from "../application/records/reuse.ts"

export function reviewedInstall(wired: Wired, state: AreaState, turns: Turns, submissions: Submissions) {
  const observeChange = observeChangesIn(wired, state, turns, submissions)
  return (input: { readonly preview: string; readonly by: Subject; readonly choice: "fresh" | "reuse" | "delete"; readonly access: ReviewAccess }) => {
  return observeChange({ ...input, action: "install", bindingChoice: facts => installationChoice(facts, input.choice) }, (accepted) =>
    submitInstall(wired, state, { ...input, accepted, hostOpen: turns.gate.open, adopt: () => turns.changing(settle(wired, state)) }))
  }
}
