import { implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import { openInstanceOwner } from "../adapters/instance-owner.ts"
import { openRuntime } from "../adapters/runtime.ts"
import { interval } from "../adapters/schedule.ts"
import type { Build, Engine, Plugins } from "../application/ports/instance.ts"
import { startPlugin } from "../application/use-cases/start-plugin.ts"
import { recordId, shutdown } from "../application/records/plugin-records.ts"
import { stopPlugin } from "../application/use-cases/stop-plugin.ts"
import type { Running } from "../contracts/running.ts"
import { failures } from "./failures.ts"
import type { RunningPorts } from "./running.contracts.ts"
import { runningDeclaration } from "./running.declaration.ts"

type Given = Pick<Engine<PluginPorts>, "factory" | "background" | "schedule">

function engine(context: Context.Context<never>, { factory, background, schedule }: Given): Plugins<PluginPorts> {
  const openOwner = (build: Build) => openInstanceOwner(build, context, failures)
  return {
    failures,
    factory,
    background,
    openOwner,
    openRuntime: (options) => openRuntime({ ...options, context, failures, openOwner: () => openOwner(options.build) }),
    interval,
    schedule,
    records: new Map(),
    phase: "open",
  }
}

/** Nobody reads the reports of a closing Host: what was left behind is logged with its plugin. */
const closeAll = (plugins: Plugins<PluginPorts>) =>
  Effect.promise(() => shutdown(plugins)).pipe(
    Effect.flatMap((left) =>
      Effect.forEach(left, ({ key, debts }) => Effect.logWarning("plugin stopped with debts", { ...key, debts }), { discard: true }),
    ),
  )

function runningOf(plugins: Plugins<PluginPorts>): Running {
  return Object.freeze({
    start: (value, manifest, ports) => startPlugin(plugins, value, manifest, ports),
    stop: (key) => stopPlugin(plugins, key),
    status: (key) => plugins.records.get(recordId(key))?.state ?? "stopped",
    invoke: (key, contribution, invocation, cause) =>
      Effect.suspend(() => {
        const record = plugins.records.get(recordId(key))
        return record?.state === "running" && record.runtime !== undefined
          ? record.runtime.call(contribution, invocation, cause, record.controller.signal)
          : Effect.fail(failures.call("unavailable", "never"))
      }),
  } satisfies Running)
}

export const runningModule = implement<RunningPorts>()(runningDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const { "instance-factory": factory, rights, history, diagnostics, schedule } = dependencies
    const background = { rights, history, diagnostics }
    const plugins = engine(yield* Effect.context(), { factory, background, schedule: schedule.schedule })
    yield* Effect.addFinalizer(() => closeAll(plugins))
    const running = runningOf(plugins)
    return { instance: running, capabilities: { "extension-foundation/host/running": running } }
  }),
)
