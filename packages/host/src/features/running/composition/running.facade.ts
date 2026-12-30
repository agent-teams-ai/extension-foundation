import { Effect } from "effect"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import type { Plugins } from "../application/ports/instance.ts"
import type { CapturedInvocation, RootLease, Running } from "../contracts/running.ts"
import { PluginBusy, SwitchUnavailable } from "../contracts/switching.ts"
import { startPlugin } from "../application/use-cases/start-plugin.ts"
import { candidateBuild } from "../application/use-cases/candidate-build.ts"
import { recordId } from "../application/records/plugin-records.ts"
import { stopPlugin } from "../application/use-cases/stop-plugin.ts"
import { failures } from "./failures.ts"
import { captureInactive, captureRetirement } from "./running.retirement.ts"

export function runningOf(plugins: Plugins<PluginPorts>): Running {
  const capture = (key: { readonly area: string; readonly plugin: string }, options: { readonly deadline: number; readonly lifetime?: RootLease }): CapturedInvocation | undefined => {
    const record = plugins.records.get(recordId(key))
    const runtime = record?.runtime
    if (record?.state !== "running" || runtime === undefined) {return undefined}
    const captured = runtime.capture(options.deadline, options.lifetime)
    if (captured === undefined) {return undefined}
    return Object.freeze(Object.assign((contribution: string, invocation: Parameters<CapturedInvocation>[1], admission: Parameters<CapturedInvocation>[2]) =>
      captured(contribution, invocation, { ...admission, admitted: () => record.state === "running" && admission.admitted() }),
    { installationId: captured.installationId, executionId: captured.executionId, current: () => record.state === "running" && captured.current(), release: captured.release }))
  }
  return Object.freeze({
    prepareWait: (key, deadline) => {
      const record = plugins.records.get(recordId(key))
      const runtime = record?.runtime
      if (record?.state !== "running" || runtime === undefined) {return undefined}
      const observed = runtime.prepareWait(deadline)
      if (observed === undefined) {return undefined}
      return { wait: observed.wait, current: () => plugins.records.get(recordId(key)) === record && record.state === "running" && record.runtime === runtime && observed.current() }
    },
    captureInactive: expected => captureInactive(plugins, expected),
    captureRetirement: expected => captureRetirement(plugins, expected),
    start: (value, manifest, ports) => startPlugin(plugins, value, manifest, ports),
    stop: (key) => stopPlugin(plugins, key),
    status: (key) => plugins.records.get(recordId(key))?.state ?? "stopped",
    capture,
    observe: key => {
      const record = plugins.records.get(recordId(key))
      const observed = record?.runtime?.observe()
      return record?.state !== "running" || observed === undefined ? undefined
        : { executionId: observed.executionId, current: () => record.state === "running" && observed.current() }
    },
    invoke: (key, contribution, invocation, admission) => Effect.suspend(() => {
      const record = plugins.records.get(recordId(key))
      return record?.state === "running" && record.runtime !== undefined
        ? record.runtime.call(contribution, invocation, admission.cause, { ...admission, signal: record.controller.signal,
          admitted: () => record.state === "running" && admission.admitted() })
        : Effect.fail(failures.call("unavailable", "later"))
    }),
    hold: (key, wait) => Effect.suspend(() => {
      const record = plugins.records.get(recordId(key))
      return record?.state !== "running" || record.runtime === undefined ? Effect.fail(new PluginBusy({ plugin: key.plugin }))
        : record.runtime.hold(wait).pipe(Effect.flatMap(ok => ok ? Effect.void : Effect.fail(new PluginBusy({ plugin: key.plugin }))))
    }),
    update: change => Effect.suspend(() => {
      const record = plugins.records.get(recordId(change.current.key))
      if (record?.runtime === undefined) {
        return Effect.fail(new SwitchUnavailable({ reason: "not-running" }))
      }
      const built = candidateBuild(plugins, record, { value: change.next, manifest: change.manifest, ports: change.ports })
      return record.runtime.update({ ...built, current: change.current, slot: change.reservation, next: change.next, deadline: change.deadline, adopt: change.adopt, admit: change.admit })
    }),
    switchStatus: (key, operation) => plugins.records.get(recordId(key))?.runtime?.inspect(operation),
    reconcile: (key, operation) => plugins.records.get(recordId(key))?.runtime?.reconcile(operation) ?? Effect.sync((): undefined => { /* No runtime owns this operation. */ }),
  } satisfies Running)
}
