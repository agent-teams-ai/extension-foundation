import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "./area-state.ts"
import type { AcceptedInstall } from "./install-attempt.ts"
import { settledRecovery } from "./recovery-claims.ts"

export function oweInstallData<Permission extends Item>(state: AreaState, attempt: AcceptedInstall<Permission>) {
  const { input, progress } = attempt
  if (!progress.targetMayExist || state.cleanupDebts.some(one => one.phase === "data" && one.set === input.facts.data && one.operation === input.operation)) {return}
  state.cleanupDebts = [...state.cleanupDebts, { plugin: input.slot.key.plugin, installationId: input.facts.installationId,
    operation: input.operation, set: input.facts.data, phase: "data", code: "pending" }]
}
export function oweInstallRecovery<Permission extends Item>(state: AreaState, attempt: AcceptedInstall<Permission>) {
  const { input, progress } = attempt
  settledRecovery(state.recovery, attempt.reservation, progress.phase === "preparation" ? progress.reason : undefined)
  if (!state.cleanupDebts.some(one => one.phase === "recovery" && one.operation === input.operation)) {
    state.cleanupDebts = [...state.cleanupDebts, { plugin: input.slot.key.plugin, installationId: input.facts.installationId,
      operation: input.operation, phase: "recovery", code: "pending" }]
  }
}
