import { Effect } from "effect"
import type { Installation } from "../../installations/contracts/installations.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import { recordId, stopRecord } from "../application/records/plugin-records.ts"
import type { Plugins } from "../application/ports/instance.ts"
import type { CapturedInactive, CapturedRetirement } from "../contracts/running.ts"
import { SwitchUnavailable } from "../contracts/switching.ts"

export function captureInactive(plugins: Plugins<PluginPorts>, expected: Installation): CapturedInactive | undefined {
  const id = recordId(expected.key)
  const record = plugins.records.get(id)
  if (record !== undefined && (record.initial.installationId !== expected.installationId ||
    record.initial.generationId !== expected.generationId || record.initial.headRevision !== expected.headRevision ||
    record.initial.digest !== expected.digest)) {return undefined}
  const current = () => plugins.phase === "open" && plugins.records.get(id) === record && (record === undefined ||
    (record.state === "failed" && record.runtime === undefined && record.abandoned.size === 0 &&
      record.failedCleanup?.complete === true && record.failedCleanup.settled))
  return current() ? Object.freeze({ current }) : undefined
}

export function captureRetirement(plugins: Plugins<PluginPorts>, input: Installation): CapturedRetirement | undefined {
  const expected = structuredClone(input)
  const id = recordId(expected.key)
  const record = plugins.records.get(id)
  const runtime = record?.runtime
  const observed = runtime?.observe()
  if (record?.state !== "running" || runtime === undefined || observed === undefined || !runtime.matches(expected)) {return undefined}
  const executionId = observed.executionId
  let started = false
  const current = () => {
    const actual = plugins.records.get(id)
    return (actual === record || (started && actual === undefined)) && runtime.matches(expected)
      && runtime.observe()?.executionId === executionId
  }
  const retire = Effect.suspend(() => {
    if (!started && !current()) {return Effect.fail(new SwitchUnavailable({ reason: "not-running" }))}
    // stopRecord writes stopping synchronously and owns both bounded and actual close.
    const flight = stopRecord(plugins, id, record)
    started = true
    return Effect.promise(() => flight)
  })
  const actual = Effect.suspend(() => Effect.promise(() => runtime.retired()))
  return Object.freeze({ installationId: expected.installationId, executionId, current, retire,
    drained: Effect.suspend(() => started ? actual : retire.pipe(Effect.andThen(actual))) })
}
