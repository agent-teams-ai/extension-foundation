import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { CleanupReport } from "./report.ts"
import type { Installation, PluginKey } from "../../installations/contracts/installations.ts"
import type { CallFailed, StartFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause, Invocation, PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"

export interface Running {
  readonly start: (value: Installation, manifest: Manifest, ports: PluginPorts) => Effect.Effect<void, StartFailed>
  readonly stop: (key: PluginKey) => Effect.Effect<CleanupReport>
  readonly status: (key: PluginKey) => "stopped" | "starting" | "running" | "stopping" | "failed"
  readonly invoke: (key: PluginKey, contribution: string, invocation: Invocation, cause: Cause) => Effect.Effect<unknown, CallFailed>
}
export type { CleanupReport } from "./report.ts"

export type { ScheduledRun, Schedule } from "./schedule.ts"
