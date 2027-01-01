import { implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import { openInstanceOwner } from "../adapters/instance-owner.ts"
import { openRuntime } from "../adapters/runtime.ts"
import { interval } from "../adapters/schedule.ts"
import type { Build, Engine, Plugins } from "../application/ports/instance.ts"
import { shutdown } from "../application/records/plugin-records.ts"
import { failures } from "./failures.ts"
import type { RunningPorts } from "./running.contracts.ts"
import { runningDeclaration } from "./running.declaration.ts"
import { runningOf } from "./running.facade.ts"
import type { Installations } from "../../installations/contracts/installations.ts"
import type { StateSets } from "../../installations/contracts/state-sets.ts"
import { generationPorts } from "../adapters/generation-ports.ts"
import { selectionStore } from "./selection-store.ts"

type Given = Pick<Engine<PluginPorts>, "factory" | "background" | "schedule">

function engine(context: Context.Context<never>, { factory, background, schedule }: Given, selection: { readonly installations: Installations; readonly sets: StateSets }): Plugins<PluginPorts> {
  const openOwner = (build: Build) => openInstanceOwner(build, context, failures)
  return {
    failures,
    bindPorts: (value, ports) => {
      const bind = generationPorts(value)
      const states = ports.states
      return { ...ports, states: { ...states, read: ref => states.read(bind(ref)),
        write: (ref, change) => states.write(bind(ref), change),
        watch: (ref, listener) => states.watch(bind(ref), listener), objectOf: ref => states.objectOf(bind(ref)) } }
    },
    retain: value => selection.sets.retain(value.key, value.data, value.digest).pipe(Effect.mapError(error => failures.start("failed", error))),
    factory,
    background,
    openOwner,
    openRuntime: (options) => openRuntime({ ...options, context, failures, installations: selectionStore(selection.installations), openOwner }),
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


export const runningModule = implement<RunningPorts>()(runningDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const { "instance-factory": factory, rights, history, diagnostics, schedule, installations, "root-lifetime": rootLifetime, "state-sets": sets } = dependencies
    const background = { rights, history, diagnostics, rootLifetime }
    const plugins = engine(yield* Effect.context(), { factory, background, schedule: schedule.schedule }, { installations, sets })
    yield* Effect.addFinalizer(() => closeAll(plugins))
    const running = runningOf(plugins)
    return { instance: running, capabilities: { "extension-foundation/host/running": running } }
  }),
)
