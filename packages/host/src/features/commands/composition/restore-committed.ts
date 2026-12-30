import { Effect } from "effect"
import type { Installation } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { sameRunningSelection } from "../application/records/area-state.ts"
import { installationDecision } from "../application/records/version-decision.ts"
import { settle } from "../application/use-cases/settle.ts"
import type { Gate } from "./gate.ts"
import type { Wired } from "./wiring.ts"

/** Repairs only activation of a proven canonical commit whose original Host publisher has finished. */
export function restoreCommitted(wired: Wired, state: AreaState, gate: Gate, selected: Installation) {
  const live = wired.neighbours.running.captureRetirement(selected), inactive = wired.neighbours.running.captureInactive(selected)
  const recorded = state.running.get(selected.key.plugin)
  const matchesLive = () => live?.current() === true
  const wasRunning = recorded !== undefined && sameRunningSelection(recorded, selected) && matchesLive()
  const expected = installationDecision(selected)
  const ownsActivation = () => {
    if (wasRunning) {return matchesLive()}
    const started = state.running.get(selected.key.plugin)
    // The area permit excludes another Host settlement. startMissing accounts for this acquisition before its post-await guard.
    return inactive?.current() === true || (started !== undefined && sameRunningSelection(started, selected))
  }
  const guard = Effect.gen(function* () {
    yield* gate.open.pipe(Effect.mapError(wired.failures.storage))
    const fresh = yield* wired.selection.observe(selected.key)
    if (!gate.current() || fresh.pending !== undefined || fresh.installation === undefined || installationDecision(fresh.installation) !== expected ||
      !ownsActivation()) {return yield* Effect.fail(wired.failures.revision(selected.key.plugin))}
  })
  return state.queue.withPermit(Effect.gen(function* () {
    if (!wasRunning && inactive?.current() !== true) {return yield* Effect.fail(wired.failures.revision(selected.key.plugin))}
    yield* guard
    yield* settle({ ...wired, adoptionGuard: guard }, state)
  })).pipe(Effect.tap(() => wired.neighbours.actions.resume(state.area)))
}
