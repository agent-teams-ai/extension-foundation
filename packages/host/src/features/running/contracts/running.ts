import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { CleanupReport } from "./report.ts"
import type { Installation, PluginKey } from "../../installations/contracts/installations.ts"
import type { CallFailed, StartFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause, Invocation, PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import type { Switching, SwitchUnavailable } from "./switching.ts"

export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface InvocationAdmission {
  readonly cause: Cause; readonly admitted: () => boolean; readonly lifetime: RootLease
}
export type CapturedInvocation = ((contribution: string, invocation: Invocation,
  admission: InvocationAdmission) => Effect.Effect<unknown, CallFailed>) & {
  readonly installationId: string
  readonly executionId: string; readonly current: () => boolean; readonly release: Effect.Effect<void>
}

/** Inert identity capture. Retirement affects this physical registration only. */
export interface CapturedRetirement {
  readonly installationId: string
  readonly executionId: string
  readonly current: () => boolean
  readonly retire: Effect.Effect<CleanupReport, SwitchUnavailable>
  /** Actual completion, independently of the bounded retirement report. */
  readonly drained: Effect.Effect<CleanupReport, SwitchUnavailable>
}
/** No native runtime owns work in this exact absent or clean failed registration. */
export interface CapturedInactive { readonly current: () => boolean }

export interface Running extends Switching {
  /** Observe the exact registration, then await only its temporary copying hold without capturing it. */
  readonly prepareWait: (key: PluginKey, deadline: number) => { readonly current: () => boolean; readonly wait: Effect.Effect<boolean> } | undefined
  readonly captureInactive: (expected: Installation) => CapturedInactive | undefined
  readonly captureRetirement: (expected: Installation) => CapturedRetirement | undefined
  /** Descriptive actual registration identity. This acquires no lease and grants no call authority. */
  readonly observe: (key: PluginKey) => { readonly executionId: string; readonly current: () => boolean } | undefined
  /** Captures one physical runtime before asynchronous authorization. Never redirects to a successor. */
  readonly capture: (key: PluginKey, options: { readonly deadline: number; readonly lifetime?: RootLease }) => CapturedInvocation | undefined
  readonly start: (value: Installation, manifest: Manifest, ports: PluginPorts) => Effect.Effect<void, StartFailed>
  readonly stop: (key: PluginKey) => Effect.Effect<CleanupReport>
  readonly status: (key: PluginKey) => "stopped" | "starting" | "running" | "stopping" | "failed"
  readonly invoke: (key: PluginKey, contribution: string, invocation: Invocation, admission: InvocationAdmission) => Effect.Effect<unknown, CallFailed>
}
export type { CleanupReport } from "./report.ts"

export type { ScheduledRun, Schedule } from "./schedule.ts"
