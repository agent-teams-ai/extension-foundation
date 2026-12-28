import { Effect } from "effect"
import type { Admission, Installation } from "../ports/records.ts"
import type { RemovalIntent } from "../ports/retention.ts"
import type { AreaState } from "../records/area-state.ts"
import { removalRecovery } from "../records/recovery-claims.ts"
import type { RemovalExecution } from "./submit-removal.ts"

/** The original accepted retirement retains its native owner and reports cleanup separately from selection. */
export function publishRemoval(state: AreaState, execution: RemovalExecution,
  attempt: { readonly current: Installation; readonly intent: RemovalIntent; readonly admit: Admission<unknown, never>; readonly context: () => boolean }) {
  return Effect.gen(function* () {
    const { current, intent } = attempt, operation = intent.slot.pending?.binding.operation
    if (operation === undefined) {return}
    const progress = yield* execution.finish(current, intent, attempt.admit, attempt.context).pipe(Effect.catch(() => Effect.sync(() => {
      removalRecovery(state.recovery, intent.slot)
      return { selected: false, operation, debts: [{ plugin: current.key.plugin, installationId: current.installationId,
        operation, phase: "recovery" as const, code: "pending" as const }] }
    })))
    if (!progress.selected) {removalRecovery(state.recovery, intent.slot)}
    state.cleanupDebts = [...state.cleanupDebts.filter(one => one.operation !== operation), ...progress.debts.map(one => ({ ...one, operation }))]
  })
}
