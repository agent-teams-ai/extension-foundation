import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { effectFor, implement } from "@get-modular/effect"
import { declareModule } from "@get-modular/assembly"
import { Context, Effect, Exit, Fiber, Layer, Scope } from "effect"
import { TestClock } from "effect/testing"
import { instanceFactoryDeclaration } from "../../src/composition/instance-factory.declaration.ts"
import { instanceFactoryModule } from "../../src/composition/instance-factory.module.ts"
import { instancesGroup } from "../../src/composition/instances.group.ts"
import { PluginFilesContract } from "../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import type { PluginFiles } from "../../src/features/plugin-instance/contracts/files.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"
import { barrier, cause, installation, key, manifest, ports } from "../features/running/support.ts"
import { contribution } from "../features/plugin-instance/support.ts"
import type { Ctx } from "../features/plugin-instance/support.ts"
import { instanceFactoryBindings } from "../bindings/instance-factory.ts"
import { runningBindings } from "../bindings/running.ts"
import type { Running } from "../../src/features/running/contracts/running.ts"
import type { InstanceFactoryPorts } from "../../src/composition/instance-factory.module.ts"

class Roots extends Context.Service<Roots, { readonly running: Running }>()("test/instance/Roots") {}

type Ports = RunningPorts & InstanceFactoryPorts

const filesModule = (files: PluginFiles) =>
  implement<Ports>()(
    declareModule({
      moduleId: "extension-foundation/host/files",
      implementationId: "extension-foundation/host/files/application",
      owner: { authority: "extension-foundation", path: ["host"] },
      provides: [PluginFilesContract.provide()],
      slots: [],
    }),
    () => Effect.succeed({ instance: files, capabilities: { [PluginFilesContract.id]: files } }),
  )

const prepare = (files: PluginFiles) =>
  effectFor<Ports>().prepare({
    profileId: "test/instances",
    modules: [runningModule, instancesGroup, filesModule(files)],
    roots: { running: runningModule },
  })

test("the Host modules are wired as the bindings say", async () => {
  const result = await prepare({ put: async () => {}, load: async () => ({}), remove: async () => {} })
  assert.equal(result.status, "prepared")
  assert.deepEqual(instanceFactoryDeclaration.slots.map((slot) => slot.slotName), instanceFactoryBindings.map((row) => row.slot))
  assert.equal(instanceFactoryModule.declaration.implementationId, runningBindings[0]?.provider)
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
    const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "acme/projects/c", {}, cause)))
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
