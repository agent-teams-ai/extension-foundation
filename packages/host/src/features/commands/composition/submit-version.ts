import { Effect } from "effect"
import type { ReviewAccess } from "../application/records/review-access.ts"
import type { Subject } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { applyVersion } from "../application/use-cases/apply-version.ts"
import { submitVersionChange } from "../application/use-cases/submit-version-change.ts"
import type { VersionChoice } from "../domain/version-choice.ts"
import { settle } from "../application/use-cases/settle.ts"
import { observeChangesIn } from "./observe-change.ts"
import type { Submissions } from "./submissions.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"

/** Native adoption acquires the area permit itself; preparation never holds that permit. */
export function reviewedVersion(wired: Wired, state: AreaState, turns: Turns, submissions: Submissions) {
  const observeChange = observeChangesIn(wired, state, turns, submissions)
  return (input: { readonly preview: string; readonly by: Subject; readonly access: ReviewAccess; readonly decision: VersionChoice }) => {
  return observeChange({ ...input, ...input.decision, bindingChoice: () => input.decision.choice }, accepted =>
    submitVersionChange(wired, state, { ...input, accepted, execution: {
      hostOpen: turns.gate.open, isCurrent: turns.gate.current,
      mode: current => wired.neighbours.running.captureInactive(current)?.current() === true ? "inactive"
        : wired.neighbours.running.captureRetirement(current)?.current() === true ? "live" : undefined,
      apply: change => applyVersion(wired, state, change),
      afterInactive: (selected, plugin) => {
        const guard = Effect.gen(function* () {
          yield* turns.gate.open.pipe(Effect.mapError(wired.failures.storage))
          const observed = yield* wired.selection.observe({ area: state.area, plugin })
          const current = observed.installation
          if (!turns.gate.current() || current?.installationId !== selected.installationId || current.generationId !== selected.generationId ||
            current.headRevision !== selected.headRevision || current.enabled !== selected.enabled || observed.pending !== undefined) {
            return yield* Effect.fail(wired.failures.revision(plugin))
          }
        })
        return turns.changing(settle({ ...wired, adoptionGuard: guard }, state)).pipe(Effect.asVoid)
      },
    } }))
  }
}
