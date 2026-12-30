import { Effect, Option } from "effect"
import type { RemovalExecution } from "../application/use-cases/submit-removal.ts"
import type { Installation } from "../application/ports/records.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { RetentionPorts } from "../application/ports/retention.ts"
import { finishRemoval } from "../application/use-cases/finish-removal.ts"
import { requireManage } from "../application/records/guard.ts"
import { settle } from "../application/use-cases/settle.ts"
import { rejectInstall } from "../application/use-cases/reject-install.ts"
import type { Gate } from "./gate.ts"
import type { Wired } from "./wiring.ts"

/** Captures one physical registration before the first async boundary. */
export function captureRemoval(wired: Wired, state: AreaState, gate: Gate, current: Installation):
  (intent: Parameters<RemovalExecution["finish"]>[1], admit: Parameters<RemovalExecution["finish"]>[2], context: () => boolean) => ReturnType<RemovalExecution["finish"]> {
    const captured = wired.neighbours.running.captureRetirement(current)
    const inactive = wired.neighbours.running.captureInactive(current)
    const running = state.running.get(current.key.plugin), failed = state.failed.get(current.key.plugin)
  return (intent, admit, context) => {
    const pending = intent.slot.pending
    if (pending === undefined) {return Effect.fail(wired.failures.revision(current.key.plugin))}
    const authorize = () => gate.open.pipe(Effect.andThen(requireManage(wired, state.area, pending.binding.by)), Effect.mapError(wired.failures.storage))
    const ports: RetentionPorts = {
      newOperation: wired.newActivity, failures: wired.failures, archive: wired.archive,
      questions: wired.permissions.questions, grants: wired.permissions.grants, settings: wired.permissions.settings, data: wired.data,
      authorize,
      selections: { observe: wired.selection.observe, complete: (slot, result) => wired.selection.completeAdmitted(slot, result, admit).pipe(Effect.mapError(wired.failures.storage)) },
      retireWork: expected => {
        if (expected.installationId !== current.installationId || expected.generationId !== current.generationId || expected.headRevision !== current.headRevision) {
          return Effect.fail(wired.failures.revision(current.key.plugin))
        }
        if (captured !== undefined) {return authorize().pipe(Effect.andThen(captured.retire), Effect.flatMap(report => report.settled ? Effect.succeed(report)
          : captured.drained.pipe(Effect.timeoutOption(1000), Effect.map(Option.getOrElse(() => report)))), Effect.mapError(wired.failures.storage))}
        return authorize().pipe(Effect.andThen(Effect.suspend(() => inactive?.current() === true
          ? Effect.succeed({ complete: true, settled: true, debts: [] }) : Effect.fail(wired.failures.revision(current.key.plugin)))))
      },
    }
    return state.queue.withPermit(Effect.gen(function* () {
      yield* authorize()
      if (!context()) {
        yield* rejectInstall(wired.technicalSelection, intent.slot, "revision-changed", wired.failures.revision(current.key.plugin))
        return { selected: false, operation: pending.binding.operation, debts: [] }
      }
      const progress = yield* finishRemoval(ports, intent)
      if (progress.selected) {
        if (state.running.get(current.key.plugin) === running) {state.running.delete(current.key.plugin)}
        if (state.failed.get(current.key.plugin) === failed) {state.failed.delete(current.key.plugin)}
        yield* gate.open
        yield* settle(wired, state)
      }
      return progress
    })).pipe(Effect.ensuring(state.changes.emit(state.area)), Effect.tap(() => wired.neighbours.actions.resume(state.area)))
  }
}

export const removalFinisher = (wired: Wired, state: AreaState, gate: Gate): RemovalExecution => ({
  hostOpen: gate.open,
  finish: (current, intent, admit, context) => captureRemoval(wired, state, gate, current)(intent, admit, context),
})
