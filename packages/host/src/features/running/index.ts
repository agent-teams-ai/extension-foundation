export type { CleanupReport, Running } from "./contracts/running.ts"
export { schedule, tick } from "./adapters/schedule.ts"
export type { ScheduledRun, Schedule } from "./contracts/schedule.ts"
export type { CapturedInvocation, CapturedInactive, CapturedRetirement, InvocationAdmission, RootLease } from "./contracts/running.ts"
export type { Switching, MatchingAdoption, SwitchReport } from "./contracts/switching.ts"
export { PluginBusy, SwitchPending, SwitchUnavailable } from "./contracts/switching.ts"

export { invocationGate } from "./adapters/gate.ts"
