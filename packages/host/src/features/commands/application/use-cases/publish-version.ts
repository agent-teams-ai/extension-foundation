import { Effect } from "effect"
import type { VersionApplicationInput } from "../ports/version-application.ts"
import type { AreaState } from "../records/area-state.ts"
import { settledRecovery } from "../records/recovery-claims.ts"
import type { VersionExecution } from "./submit-version-change.ts"

/** The original accepted writer transfers publication to its actual Host or native owner exactly once. */
export function publishVersion(state: AreaState, execution: Pick<VersionExecution, "apply" | "afterInactive">, input: VersionApplicationInput) {
  return Effect.gen(function* () {
    const { reservation } = input, accepted = reservation.pending
    if (accepted === undefined) {return}
    const progress = yield* execution.apply(input)
    // A bare stage marker or duplicate invocation never proves settlement of the original publisher.
    if (progress.ownership === "host" && progress.publication === "pending" && progress.reason !== "preparation-unobserved") {
      settledRecovery(state.recovery, reservation, progress.reason)
    }
    if (input.mode === "inactive" && progress.publication === "committed" && accepted.selection !== undefined) {
      settledRecovery(state.recovery, reservation)
      yield* execution.afterInactive(accepted.selection, reservation.key.plugin).pipe(Effect.catch(failure => Effect.sync(() => {
        state.cleanupDebts = [...state.cleanupDebts, { plugin: reservation.key.plugin, installationId: accepted.installationId,
          operation: accepted.binding.operation, phase: "recovery", code: "pending" }]
      }).pipe(Effect.andThen(Effect.fail(failure)))))
      state.recovery.delete(JSON.stringify([reservation.key.plugin, accepted.binding.operation]))
    }
  })
}
