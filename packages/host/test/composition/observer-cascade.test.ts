import { installationsGroup } from "../../src/features/installations/composition/installations.group.ts"
import { grantsGroup } from "../../src/features/grants/composition/grants.group.ts"
import { rootLifetimeGroup } from "../../src/features/root-lifetime/composition/root-lifetime.group.ts"
import type { RootLifetimePorts } from "../../src/features/root-lifetime/composition/root-lifetime.contracts.ts"
import type { Installations } from "../../src/features/installations/contracts/installations.ts"
import { scheduleModule } from "./schedule.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { declareModule, input } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { openAccess, rightsModule } from "./doubles.ts"
import { collectionsInputDeclaration } from "../../src/composition/host-inputs.declaration.ts"
import { instancesGroup } from "../../src/composition/instances.group.ts"
import type { InstanceFactoryPorts } from "../../src/composition/instance-factory.module.ts"
import type { HistoryPorts } from "../../src/features/history/composition/history.contracts.ts"
import {
  AccessContract,
  ActionsContract,
  ApplicationCollectionsContract,
  ApplicationEventsContract,
  CapabilitiesContract,
  DiagnosticsContract,
  PluginStorageContract,
  RunningContract,
} from "../../src/features/actions/composition/actions.contracts.ts"
import type { ActionsPorts } from "../../src/features/actions/composition/actions.contracts.ts"
import { actionsGroup } from "../../src/features/actions/composition/actions.group.ts"
import type { Actions } from "../../src/features/actions/contracts/actions.ts"
import { CallsContract } from "../../src/features/calls/composition/calls.contracts.ts"
import type { CallsPorts } from "../../src/features/calls/composition/calls.contracts.ts"
import { callsGroup } from "../../src/features/calls/composition/calls.group.ts"
import type { Calls } from "../../src/features/calls/index.ts"
import { PluginFilesContract } from "../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import type { PluginFiles } from "../../src/features/plugin-instance/contracts/files.ts"
import type { PluginPorts } from "../../src/features/plugin-instance/index.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import type { Running } from "../../src/features/running/contracts/running.ts"
import { historyGroup } from "../../src/features/history/composition/history.group.ts"
import {
  InstallationsContract,
  PluginHistoryContract,
} from "../../src/features/history/composition/history.contracts.ts"
import { createMemoryHistory } from "../../src/features/history/testing/memory-history.ts"
import { createMemoryStorage } from "../../src/testing.ts"
import { contribution, manifest, operation } from "../features/actions/manifests.ts"
import { cause } from "../features/actions/support.ts"
import { installation, key, ports } from "../features/running/support.ts"
import type { Ctx } from "../features/plugin-instance/support.ts"

type Ports = ActionsPorts & CallsPorts & RunningPorts & InstanceFactoryPorts & HistoryPorts & RootLifetimePorts

const op = "acme/app/save"
const title = { title: "a" }
const owner = { authority: "extension-foundation", path: ["host"] }

const app = (long: boolean) =>
  manifest("acme/app", {
    operations: [operation(op, long ? { long: true } : {})],
    contributes: [contribution("acme/app/h", "handle", op, { file: "logic/h.js" })],
  })
const observer = manifest("x/o", {
  contributes: [contribution("x/o/p", "observe", op, { file: "logic/o.js", uses: [{ id: op }] })],
})

const fakes = (diagnostics: string[], files: PluginFiles) => {
  const access = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/access",
      implementationId: "extension-foundation/host/access/memory",
      owner,
      provides: [AccessContract.provide(), CapabilitiesContract.provide()],
      slots: [],
    }),
    () => {
      const value = {
        ...openAccess,
        list: () => [],
        run: () => Promise.reject(new Error("not used")),
      }
      return Effect.succeed({
        instance: value,
        capabilities: { "extension-foundation/host/access": value, "extension-foundation/host/capabilities": value },
      })
    },
  )
  const records = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/diagnostics",
      implementationId: "extension-foundation/host/diagnostics/memory",
      owner,
      provides: [DiagnosticsContract.provide()],
      slots: [],
    }),
    () => {
      const value = {
        record: (_area: string, entry: { readonly code: string }) => Effect.sync(() => void diagnostics.push(entry.code)),
        list: () => Effect.succeed([]),
      }
      return Effect.succeed({ instance: value, capabilities: { "extension-foundation/host/diagnostics": value } })
    },
  )
  const stored = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/files",
      implementationId: "extension-foundation/host/files/application",
      owner,
      provides: [PluginFilesContract.provide()],
      slots: [],
    }),
    () => Effect.succeed({ instance: files, capabilities: { [PluginFilesContract.id]: files } }),
  )
  const storage = createMemoryStorage()
  const events = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/storage",
      implementationId: "extension-foundation/host/storage/memory",
      owner,
      provides: [PluginStorageContract.provide()],
      slots: [],
    }),
    () => Effect.succeed({ instance: storage, capabilities: { [PluginStorageContract.id]: storage } }),
  )
  const lines = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/plugin-history",
      implementationId: "extension-foundation/host/plugin-history/memory",
      owner,
      provides: [PluginHistoryContract.provide()],
      slots: [],
    }),
    () => {
      const value = createMemoryHistory()
      return Effect.succeed({ instance: value, capabilities: { [PluginHistoryContract.id]: value } })
    },
  )
  return [access, records, stored, events, lines] as const
}

interface Host {
  readonly actions: Actions
  readonly calls: Calls
  readonly running: Running
  readonly installations: Installations
}

class Roots extends Context.Service<Roots, { readonly app: Host }>()("test/cascade/Roots") {}

const prepare = (diagnostics: string[], files: PluginFiles) => {
  const root = implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/test-root",
      implementationId: "extension-foundation/host/test-root/default",
      owner,
      provides: [],
      slots: [
        ActionsContract.slot("actions", required()),
        CallsContract.slot("calls", required()),
        RunningContract.slot("running", required()),
        InstallationsContract.slot("installations", required()),
      ],
    }),
    (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<Ports>().prepare({
    profileId: "test/observer-cascade",
    modules: [
      actionsGroup, callsGroup, runningModule, scheduleModule, historyGroup, rightsModule, instancesGroup,
      installationsGroup, grantsGroup, rootLifetimeGroup,
      ...fakes(diagnostics, files), root,
    ],
    inputs: {
      collections: input<Ports>()(collectionsInputDeclaration),
      events: input<Ports>()(
        declareModule({
          moduleId: "extension-foundation/host/test-events",
          implementationId: "extension-foundation/host/test-events/input",
          owner,
          provides: [ApplicationEventsContract.provide()],
          slots: [],
        }),
      ),
    },
    roots: { app: root },
  })
}

/** Lets work without timers run until the observer has stopped being called. */
const quiet = (seen: () => number) =>
  Effect.promise(async () => {
    let last = -1
    let still = 0
    while (still < 50) {
      await new Promise(setImmediate)
      still = last === seen() ? still + 1 : 0
      last = seen()
    }
  })

// The observer starts the observed operation again, without waiting for it.
async function cascade(long: boolean, starts: number) {
  let observed = 0
  const diagnostics: string[] = []
  const files: PluginFiles = {
    put: async () => {}, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) },
    remove: async () => {},
    load: async (_digest, path) => ({
      run:
        path === "logic/h.js"
          ? async (given: Json) => given
          : async (_given: Json, ctx: Ctx) => {
              observed += 1
              for (let started = 0; started < starts; started += 1) {
                void ctx.call({ op }, title).catch(() => {})
              }
            },
    }),
  }
  const result = await prepare(diagnostics, files)
  if (result.status !== "prepared") {
    assert.fail(JSON.stringify(result))
  }
  const program = Effect.flatMap(Roots, ({ app: host }) =>
    Effect.gen(function* () {
      const given: PluginPorts = {
        ...ports,
        call: (caller, target, value, { cause, lifetime, installationId }) =>
          host.calls.callNested({ area: "team", target, input: value, caller, cause, installationId }, lifetime),
      }
      const declared = app(long)
      const appInstallation = yield* host.installations.create(installation("acme/app", "team"), declared)
      const observerInstallation = yield* host.installations.create(installation("x/o", "team"), observer)
      yield* host.running.start(appInstallation, declared, given)
      yield* host.running.start(observerInstallation, observer, given)
      yield* host.actions.prepare("team", [
        { installation: appInstallation, manifest: declared },
        { installation: observerInstallation, manifest: observer },
      ], { revision: 1, picked: {}, order: {} }, new Set()).publish
      yield* host.actions.resume("team")
      const save = (root: string) =>
        host.calls.call({ area: "team", target: op, input: title, cause: cause({ activity: root, root }) })
      yield* save("first")
      yield* quiet(() => observed)
      const first = observed
      yield* save("second")
      yield* quiet(() => observed)
      const second = observed - first
      const stopped = []
      for (const plugin of ["acme/app", "x/o"]) {
        stopped.push((yield* host.running.stop(key(plugin, "team"))).complete)
      }
      return { first, second, stopped, diagnostics }
    }),
  )
  return Effect.runPromise(
    program.pipe(Effect.provide(Layer.provideMerge(
      result.prepared.layer(Roots, { inputs: { events: { [ApplicationEventsContract.id]: [] }, collections: { [ApplicationCollectionsContract.id]: [] } } }),
      TestClock.layer(),
    )), Effect.scoped),
  )
}

// Twice is what the depth limit alone ends; three times needs the counter of the root.
for (const { long, starts } of [{ long: false, starts: 2 }, { long: true, starts: 2 }, { long: true, starts: 3 }]) {
  test(`an observer starts ${starts} ${long ? "long" : "ordinary"} calls without await: the root ends`, async () => {
    const seen = await cascade(long, starts)
    assert.ok(seen.first >= 1 && seen.first <= 1_000, String(seen.first))
    assert.ok(seen.second >= 1 && seen.second <= 1_000, String(seen.second))
    assert.deepEqual(seen.stopped, [true, true])
    assert.equal(seen.diagnostics.includes("cascade-limit"), starts > 2)
  })
}
