import { scheduleDeclaration, scheduleModule } from "./schedule.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { effectFor, implement, type EffectAssembly } from "@get-modular/effect"
import { smoke } from "@get-modular/effect/testing"
import { declareModule } from "@get-modular/assembly"
import { Context, Effect, Exit, Fiber, Layer, Scope } from "effect"
import { TestClock } from "effect/testing"
import { instanceFactoryDeclaration } from "../../src/composition/instance-factory.declaration.ts"
import { instanceFactoryModule } from "../../src/composition/instance-factory.module.ts"
import { instancesGroup } from "../../src/composition/instances.group.ts"
import { PluginFilesContract, type PluginInstancePorts } from "../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import type { PluginFiles } from "../../src/features/plugin-instance/contracts/files.ts"
import type { InstanceFactory } from "../../src/features/plugin-instance/contracts/instance-factory.ts"
import type { StartFailed } from "../../src/features/plugin-instance/contracts/errors.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"
import { barrier, cause, installation, key, manifest, ports } from "../features/running/support.ts"
import { contribution, installation as pluginInstallation, manifest as pluginManifest, operation, ports as pluginPorts } from "../features/plugin-instance/support.ts"
import type { Ctx } from "../features/plugin-instance/support.ts"
import { instanceFactoryBindings } from "../bindings/instance-factory.ts"
import { runningBindings } from "../bindings/running.ts"
import { pluginInstanceBindings } from "../bindings/plugin-instance.ts"
import { checkBindings } from "../bindings/wiring.ts"
import { preparePluginInstance } from "../../src/composition/plugin-instance.root.ts"
import {
  filesInputDeclaration,
  installationInputDeclaration,
  manifestInputDeclaration,
  pluginInstanceDeclaration,
  portsInputDeclaration,
} from "../../src/features/plugin-instance/composition/plugin-instance.declaration.ts"
import { runningDeclaration } from "../../src/features/running/composition/running.declaration.ts"
import { rightsDeclaration, rightsModule } from "./doubles.ts"
import { diagnosticsDeclaration } from "../../src/features/diagnostics/composition/diagnostics.declaration.ts"
import { diagnosticsModule } from "../../src/features/diagnostics/composition/diagnostics.module.ts"
import type { Running } from "../../src/features/running/contracts/running.ts"
import { HistoryContract } from "../../src/features/history/composition/history.contracts.ts"
import type { History } from "../../src/features/history/contracts/history.ts"
import type { InstanceFactoryPorts } from "../../src/composition/instance-factory.module.ts"

class Roots extends Context.Service<Roots, { readonly running: Running }>()("test/instance/Roots") {}
class FactoryRoots extends Context.Service<FactoryRoots, { readonly factory: InstanceFactory }>()("test/instance/FactoryRoots") {}

type Ports = RunningPorts & InstanceFactoryPorts

const filesDeclaration = declareModule({
  moduleId: "extension-foundation/host/files",
  implementationId: "extension-foundation/host/files/application",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginFilesContract.provide()],
  slots: [],
})

const filesModule = (files: PluginFiles) =>
  implement<Ports>()(filesDeclaration, () =>
    Effect.succeed({ instance: files, capabilities: { [PluginFilesContract.id]: files } }),
  )

const historyDeclaration = declareModule({
  moduleId: "extension-foundation/host/history",
  implementationId: "extension-foundation/host/history/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [HistoryContract.provide()],
  slots: [],
})

const history: History = {
  start: () => Effect.void,
  finish: () => Effect.succeed({ done: [] }),
  decided: () => Effect.void,
  activities: () => Effect.succeed([]),
}

const historyModule = implement<Ports>()(historyDeclaration, () =>
  Effect.succeed({ instance: history, capabilities: { [HistoryContract.id]: history } }))

const prepare = (files: PluginFiles) =>
  effectFor<Ports>().prepare({
    profileId: "test/instances",
    modules: [
      runningModule, scheduleModule, historyModule, rightsModule, diagnosticsModule, instancesGroup, filesModule(files),
    ],
    roots: { running: runningModule },
  })

test("the Host modules are wired as the bindings say", async () => {
  const result = await prepare({ put: async () => {}, load: async () => ({}), remove: async () => {} })
  if (result.status !== "prepared") {
    assert.fail("the Host modules do not compose")
  }
  const declarations = [
    runningDeclaration, instanceFactoryDeclaration, filesDeclaration, diagnosticsDeclaration,
    historyDeclaration, rightsDeclaration, scheduleDeclaration,
  ]
  checkBindings(result.composition, declarations, {
    bindings: [...runningBindings, ...instanceFactoryBindings],
    roots: [runningDeclaration.implementationId],
    unused: { "extension-foundation/host/running": runningDeclaration.implementationId },
  })
})

test("the inner root binds the four inputs as the bindings say", async () => {
  const result = await preparePluginInstance()
  if (result.status !== "prepared") {
    assert.fail("plugin-instance does not compose")
  }
  const declarations = [
    pluginInstanceDeclaration,
    installationInputDeclaration,
    manifestInputDeclaration,
    portsInputDeclaration,
    filesInputDeclaration,
  ]
  checkBindings(result.composition, declarations, {
    bindings: pluginInstanceBindings,
    roots: [pluginInstanceDeclaration.implementationId],
  })
})

test("native smoke prepares the actual plugin-instance root through its supplied API", async () => {
  let loads = 0
  let disposals = 0
  const files = {
    put: async () => {}, load: async () => { loads += 1; return {} }, remove: async () => {},
    [Symbol.dispose]: () => { disposals += 1 },
  }
  const inputs = {
    installation: { "extension-foundation/host/plugin-installation": pluginInstallation() },
    manifest: { "extension-foundation/host/plugin-manifest": pluginManifest([]) },
    ports: { "extension-foundation/host/plugin-ports": pluginPorts },
    files: { "extension-foundation/host/files": files },
  }
  const preparations = new Set<unknown>()
  const steps = await Effect.runPromise(smoke({
    compose: async (api: EffectAssembly<PluginInstancePorts>) => {
      const result = await preparePluginInstance({
        prepare: async (input) => {
          const prepared = await api.prepare(input)
          preparations.add(prepared)
          return prepared
        },
      })
      assert.ok(preparations.has(result))
      return result
    },
    inputs,
  }))
  assert.equal(preparations.size, 1)
  const target = pluginInstanceDeclaration.implementationId
  assert.deepEqual(steps, [
    { inject: "none" },
    { inject: "fail", at: target },
    { inject: "die", at: target },
    { inject: "interrupt", at: target },
  ])
  const foreign = await Effect.runPromise(Effect.flip(smoke({
    compose: (_api: EffectAssembly<PluginInstancePorts>) => preparePluginInstance(),
    inputs,
  })))
  assert.equal(foreign.code, "conformance.smoke.failed")
  assert.match(foreign.message, /preparation its api did not produce/u)
  assert.equal(loads, 0)
  assert.equal(disposals, 0)
})

test("the factory builds fresh instances in caller scopes and leaves borrowed files open", async () => {
  const loads: string[] = []
  let disposals = 0
  const released: string[] = []
  const files = {
    put: async () => {},
    load: async (digest: string) => {
      assert.equal(disposals, 0)
      loads.push(digest)
      return { run: async () => digest }
    },
    remove: async () => {},
    [Symbol.dispose]: () => { disposals += 1 },
  }
  const entry = contribution()
  const baseManifest = pluginManifest([entry])
  const instanceManifest = { ...baseManifest, opens: { ...baseManifest.opens, operations: [operation([])] } }
  const program = Effect.gen(function* () {
    yield* Effect.addFinalizer(() => Effect.sync(() => files[Symbol.dispose]()))
    const result = yield* Effect.promise(() => effectFor<Ports>().prepare({
      profileId: "test/instance-factory",
      modules: [instancesGroup, filesModule(files)],
      roots: { factory: instanceFactoryModule },
    }))
    if (result.status !== "prepared") {
      assert.fail(JSON.stringify(result))
    }
    assert.deepEqual(loads, [])
    const built = yield* Layer.build(result.prepared.layer(FactoryRoots))
    const { factory } = Context.get(built, FactoryRoots)
    const firstScope = yield* Scope.fork(yield* Scope.Scope)
    const secondScope = yield* Scope.fork(yield* Scope.Scope)
    const run = (digest: string) => factory.create({ ...pluginInstallation(), digest }, instanceManifest, pluginPorts)
    const build = (digest: string) => Effect.gen(function* () {
      yield* Effect.addFinalizer(() => Effect.sync(() => void released.push(digest)))
      return yield* run(digest)
    })

    // An ordinary runnable Effect must not hide the instance's Scope obligation.
    // @ts-expect-error Scope.Scope is required by create.
    const withoutScope: Effect.Effect<unknown, StartFailed> = run("unused")
    void withoutScope

    const first = yield* Scope.provide(build("sha256:first"), firstScope)
    const second = yield* Scope.provide(build("sha256:second"), secondScope)
    assert.notEqual(first, second)
    assert.deepEqual(loads, [])
    assert.deepEqual(released, [])
    const invoke = (instance: typeof first) =>
      Effect.promise(() => instance.invoke(entry.id, {}, { ...cause, deadline: Number.MAX_SAFE_INTEGER }, new AbortController().signal))
    assert.equal(yield* invoke(first), "sha256:first")
    yield* Scope.close(firstScope, Exit.void)
    assert.deepEqual(released, ["sha256:first"])
    assert.equal(yield* invoke(second), "sha256:second")
    assert.equal(yield* invoke(second), "sha256:second")
    yield* Scope.close(secondScope, Exit.void)
    assert.deepEqual(released, ["sha256:first", "sha256:second"])
    assert.deepEqual(loads, ["sha256:first", "sha256:second"])
    assert.equal(disposals, 0)
    yield* Effect.promise(() => files.load("sha256:external-owner"))
    assert.deepEqual(loads, ["sha256:first", "sha256:second", "sha256:external-owner"])
  })
  await Effect.runPromise(Effect.scoped(program))
  assert.equal(disposals, 1)
})

test("a call that ignores the signal is left, and its later write is refused", async () => {
  const gate = barrier()
  const written = barrier()
  let writes = 0
  let code = ""
  const run = async (_input: Json, ctx: Ctx) => {
    await gate.wait()
    code = await ctx.state({ id: "acme/projects/selected" }).set(2).then(
      () => "written",
      (error: unknown) => String(Reflect.get(Object(error), "code")),
    )
    void written.wait()
  }
  const result = await prepare({ put: async () => {}, load: async () => ({ run }), remove: async () => {} })
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const program = Effect.gen(function* () {
    const scope = yield* Scope.make()
    const built = yield* Layer.build(result.prepared.layer(Roots)).pipe(Effect.provideService(Scope.Scope, scope))
    const { running } = Context.get(built, Roots)
    yield* running.start(installation(), manifest([contribution()]), {
      ...ports,
      states: {
        ...ports.states,
        write: () => Effect.sync(() => ({ revision: ++writes, value: null, activity: undefined })),
      },
    })
    const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "acme/projects/c", { readOnly: false }, cause)))
    yield* gate.entered
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    const report = yield* Fiber.join(stopping)
    assert.equal(report.debts.length, 1)
    assert.equal((yield* Fiber.join(call)).code, "cancelled")
    gate.release()
    yield* written.entered
    yield* Scope.close(scope, Exit.void)
  })
  await Effect.runPromise(Effect.scoped(program).pipe(Effect.provide(TestClock.layer())))
  assert.deepEqual([code, writes], ["unavailable", 0])
})

test("a write in flight keeps a plugin from a clean stop, and its nested port call is interrupted", async () => {
  const gate = barrier()
  const nested = barrier()
  const log: string[] = []
  const run = async (_input: Json, ctx: Ctx) => {
    void ctx.notify(1).catch(() => {})
    await ctx.state({ id: "acme/projects/selected" }).set(1)
  }
  const result = await prepare({ put: async () => {}, load: async () => ({ run }), remove: async () => {} })
  if (result.status !== "prepared") {
    assert.fail("the Host modules do not compose")
  }
  const program = Effect.gen(function* () {
    const scope = yield* Scope.make()
    const built = yield* Layer.build(result.prepared.layer(Roots)).pipe(Effect.provideService(Scope.Scope, scope))
    const { running } = Context.get(built, Roots)
    yield* running.start(installation(), manifest([contribution({ uses: [{ id: "host/notify" }] })]), {
      call: () =>
        nested.block.pipe(
          Effect.as(null),
          Effect.onInterrupt(() => Effect.sync(() => log.push("nested interrupted"))),
        ),
      readForeign: ports.readForeign,
      settings: ports.settings,
      states: {
        ...ports.states,
        write: () =>
          gate.block.pipe(
            Effect.andThen(
              Effect.sync(() => {
                log.push("written")
                return { revision: 1, value: null, activity: undefined }
              }),
            ),
          ),
      },
    })
    const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "acme/projects/c", { readOnly: false }, cause)))
    yield* gate.entered
    yield* nested.entered
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    const report = yield* Fiber.join(stopping)
    assert.equal(report.complete, false)
    assert.equal(report.debts.length, 1)
    yield* Fiber.join(call)
    gate.release()
    yield* Effect.promise(() => new Promise(setImmediate))
    yield* Scope.close(scope, Exit.void)
  })
  await Effect.runPromise(Effect.scoped(program).pipe(Effect.provide(TestClock.layer())))
  assert.deepEqual(log, ["nested interrupted", "written"])
})
