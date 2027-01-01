import { recoverSelections } from "../application/use-cases/recover-selection.ts"
import { recoverRemoval } from "./recover-removal.ts"
import { finishReuse } from "../application/use-cases/finish-reuse.ts"
import { restoreCommitted } from "./restore-committed.ts"
import { maintainStateSets } from "../application/use-cases/maintain-state-sets.ts"
import { Effect } from "effect"
import type { ArchiveMaintenancePorts } from "../application/ports/retention.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { maintainArchives } from "../application/use-cases/maintain-archives.ts"
import type { Gate } from "./gate.ts"
import type { Wired } from "./wiring.ts"

/** The same actual cleanup pass serves open and daily maintenance, including zero active plugins. */
export function maintainArea(wired: Wired, state: AreaState, gate: Gate): Effect.Effect<void> {
  const ports: ArchiveMaintenancePorts = {
    newOperation: wired.newActivity, failures: wired.failures,
    authorize: () => gate.open.pipe(Effect.mapError(wired.failures.storage)),
    selections: wired.selection, archive: wired.archive, settings: wired.permissions.settings, data: wired.data,
    finishReuse: archive => gate.open.pipe(Effect.andThen(finishReuse(wired, archive)), Effect.mapError(wired.failures.storage)),
    change: (work) => state.queue.withPermit(work),
  }
  return Effect.gen(function* () {
    const recovery = yield* recoverSelections({ ...wired, recoverRemoval: slot => recoverRemoval(wired, state, gate, slot),
      restoreCommitted: selected => restoreCommitted(wired, state, gate, selected) }, state.area, state.recovery)
    const data = yield* maintainStateSets(wired.stateSets, state.area, [...state.cleanupDebts, ...recovery])
    const archive = yield* maintainArchives(ports, state.area)
    state.cleanupDebts = [...recovery.filter((debt) => debt.phase === "recovery" || debt.phase === "retirement"), ...data, ...archive.debts]
  }).pipe(
    Effect.catchCause(() => Effect.sync(() => { state.cleanupDebts = [{ phase: "archive", code: "storage-failed" }] })),
    Effect.flatMap(() => state.cleanupDebts.length === 0 ? Effect.void : wired.neighbours.diagnostics.record(state.area, {
      code: "cleanup-pending", activity: wired.newActivity(), detail: { debts: state.cleanupDebts.slice(0, 32).map((debt) => ({ ...debt })), total: state.cleanupDebts.length },
    }).pipe(Effect.catchCause(() => Effect.logWarning("cleanup-pending")))),
  )
}
