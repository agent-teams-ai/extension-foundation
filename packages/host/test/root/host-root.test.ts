import assert from "node:assert/strict"
import test from "node:test"
import { effectFor, implement, input } from "@get-modular/effect"
import { Cause, Effect, Exit, Layer, Scope } from "effect"
import { instanceFactoryModule } from "../../src/composition/instance-factory.module.ts"
import {
  capabilitiesInputDeclaration, eventsInputDeclaration, filesInputDeclaration, sourcesInputDeclaration,
  storageInputDeclaration,
} from "../../src/composition/host-inputs.declaration.ts"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { HostPorts } from "../../src/composition/host.root.ts"
import { instanceFactoryDeclaration } from "../../src/composition/instance-factory.declaration.ts"
import { testAccessDeclaration } from "../../src/features/access/composition/access.declaration.ts"
import { testAllowAll } from "../../src/features/access/adapters/test-allow-all.ts"
import { actionsDeclaration } from "../../src/features/actions/composition/actions.declaration.ts"
import { actionsModule } from "../../src/features/actions/composition/actions.module.ts"
import { callsDeclaration } from "../../src/features/calls/composition/calls.declaration.ts"
import { callsModule } from "../../src/features/calls/composition/calls.module.ts"
import { commandsDeclaration } from "../../src/features/commands/composition/commands.declaration.ts"
import { commandsModule } from "../../src/features/commands/composition/commands.module.ts"
import { diagnosticsDeclaration } from "../../src/features/diagnostics/composition/diagnostics.declaration.ts"
import { diagnosticsModule } from "../../src/features/diagnostics/composition/diagnostics.module.ts"
import { installationsDeclaration } from "../../src/features/installations/composition/installations.declaration.ts"
import { installationsModule } from "../../src/features/installations/composition/installations.module.ts"
import { pluginStatesDeclaration } from "../../src/features/installations/composition/plugin-states.declaration.ts"
import { pluginStatesModule } from "../../src/features/installations/composition/plugin-states.module.ts"
import { packagesDeclaration } from "../../src/features/packages/composition/packages.declaration.ts"
import { packagesModule } from "../../src/features/packages/composition/packages.module.ts"
import { relationGraphDeclaration } from "../../src/features/relation-graph/composition/relation-graph.declaration.ts"
import { relationGraphModule } from "../../src/features/relation-graph/composition/relation-graph.module.ts"
import { runningDeclaration } from "../../src/features/running/composition/running.declaration.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import { historyDeclaration } from "../../src/features/history/composition/history.declaration.ts"
import { historyModule } from "../../src/features/history/composition/history.module.ts"
import type { HistoryPorts } from "../../src/features/history/composition/history.contracts.ts"
import { standInPluginHistoryDeclaration, standInRightsDeclaration } from "../../src/features/running/composition/temporary-stand-ins.declaration.ts"
import { standInPluginHistoryModule, standInRightsModule } from "../../src/features/running/composition/temporary-stand-ins.module.ts"
import type { AccessPorts } from "../../src/features/access/composition/access.contracts.ts"
import type { ActionsPorts } from "../../src/features/actions/composition/actions.contracts.ts"
import type { CallsPorts } from "../../src/features/calls/composition/calls.contracts.ts"
import type { CommandsPorts } from "../../src/features/commands/composition/commands.contracts.ts"
import type { DiagnosticsPorts } from "../../src/features/diagnostics/composition/diagnostics.contracts.ts"
import type { InstallationsPorts } from "../../src/features/installations/composition/installations.contracts.ts"
import type { PackagesPorts } from "../../src/features/packages/composition/packages.contracts.ts"
import type { RelationGraphPorts } from "../../src/features/relation-graph/composition/relation-graph.contracts.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"
import type { InstanceFactoryPorts } from "../../src/composition/instance-factory.module.ts"
import type { Commands } from "../../src/features/commands/contracts/commands.ts"
import { createMemoryStorage } from "../../src/testing.ts"
import { hostBindings } from "../bindings/index.ts"
import { checkBindings } from "../bindings/wiring.ts"

const declarations = [
  testAccessDeclaration, actionsDeclaration, callsDeclaration, commandsDeclaration, diagnosticsDeclaration,
  installationsDeclaration, pluginStatesDeclaration, instanceFactoryDeclaration, packagesDeclaration,
  relationGraphDeclaration, runningDeclaration, storageInputDeclaration, filesInputDeclaration,
  capabilitiesInputDeclaration, eventsInputDeclaration, sourcesInputDeclaration,
  historyDeclaration, standInPluginHistoryDeclaration, standInRightsDeclaration,
]

const inputs = {
  storage: { "extension-foundation/host/storage": createMemoryStorage() },
  files: { "extension-foundation/host/files": { put: async () => {}, load: async () => ({}), remove: async () => {} } },
  capabilities: { "extension-foundation/host/capabilities": { list: () => [], run: async () => null } },
  events: { "extension-foundation/host/application-events": [] },
  sources: { "extension-foundation/host/package-sources": [] },
}

const composed = async () => {
  const result = await prepareHost()
  if (result.status !== "prepared") {
    assert.fail("the Host does not compose")
  }
  return result
}

test("the Host modules are wired as the bindings say", async () => {
  const result = await composed()
  checkBindings(result.composition, declarations, {
    bindings: hostBindings,
    roots: ["extension-foundation/host/commands/default"],
    // The root provides it to the application, no module of the Host consumes it.
    unused: { "extension-foundation/host/commands": "extension-foundation/host/commands/default" },
  })
})

// A module is released before every module it uses: the slots give this order.
test("commands is released before calls, actions and running, in that order", async () => {
  const { composition } = await composed()
  const uses = (consumer: string): readonly string[] =>
    composition.plan.bindings
      .filter((binding) => binding.consumerImplementationId === `extension-foundation/host/${consumer}/default`)
      .flatMap((binding) => binding.providerImplementationIds)
  const used = (consumer: string, provider: string) =>
    assert.ok(uses(consumer).includes(`extension-foundation/host/${provider}/default`), `${consumer} -> ${provider}`)
  used("commands", "calls")
  used("commands", "actions")
  used("commands", "running")
  used("calls", "actions")
  used("actions", "running")
  used("calls", "history")
  used("running", "history")
  used("history", "installations")
})

// Every module in turn fails or is interrupted while it is built: what was acquired is released.
const interrupted = Effect.interrupt
const dead = Effect.die(new Error("broken"))

// The root must keep the type of its instance, although this construction never answers.
const answering = (construction: Effect.Effect<never>): Effect.Effect<{
  readonly instance: Commands
  readonly capabilities: { readonly "extension-foundation/host/commands": Commands }
}> => construction

const chosenModules = (index: number, construction: Effect.Effect<never>) =>
  [
    index === 0 ? implement<ActionsPorts>()(actionsDeclaration, () => construction) : actionsModule,
    index === 1 ? implement<CallsPorts>()(callsDeclaration, () => construction) : callsModule,
    index === 2 ? implement<CommandsPorts>()(commandsDeclaration, () => answering(construction)) : commandsModule,
    index === 3 ? implement<DiagnosticsPorts>()(diagnosticsDeclaration, () => construction) : diagnosticsModule,
    index === 4 ? implement<InstallationsPorts>()(installationsDeclaration, () => construction) : installationsModule,
    index === 5 ? implement<InstallationsPorts>()(pluginStatesDeclaration, () => construction) : pluginStatesModule,
    index === 6 ? implement<InstanceFactoryPorts>()(instanceFactoryDeclaration, () => construction) : instanceFactoryModule,
    index === 7 ? implement<PackagesPorts>()(packagesDeclaration, () => construction) : packagesModule,
    index === 8 ? implement<RelationGraphPorts>()(relationGraphDeclaration, () => construction) : relationGraphModule,
    index === 9 ? implement<RunningPorts>()(runningDeclaration, () => construction) : runningModule,
    index === 11
      ? implement<RunningPorts>()(standInPluginHistoryDeclaration, () => construction)
      : standInPluginHistoryModule,
    index === 12 ? implement<RunningPorts>()(standInRightsDeclaration, () => construction) : standInRightsModule,
    index === 13 ? implement<HistoryPorts>()(historyDeclaration, () => construction) : historyModule,
  ] as const

async function buildWith(index: number, construction: Effect.Effect<never>) {
  const counts = { acquired: 0, released: 0 }
  const access = index === 10
    ? implement<AccessPorts>()(testAccessDeclaration, () => construction)
    : implement<AccessPorts>()(testAccessDeclaration, () =>
      Effect.acquireRelease(
        Effect.sync(() => {
          counts.acquired += 1
          return { instance: testAllowAll, capabilities: { "extension-foundation/host/access": testAllowAll } }
        }),
        () => Effect.sync(() => void (counts.released += 1)),
      ))
  const [actions, calls, commands, diagnostics, installations, states, factory, packages, graph, running, pluginHistory, rights, history] =
    chosenModules(index, construction)
  const result = await effectFor<HostPorts>().prepare({
    profileId: "test/host",
    modules: [actions, calls, commands, diagnostics, installations, states, factory, packages, graph, running, pluginHistory, rights, history, access],
    roots: { commands },
    inputs: {
      storage: input<HostPorts>()(storageInputDeclaration),
      files: input<HostPorts>()(filesInputDeclaration),
      capabilities: input<HostPorts>()(capabilitiesInputDeclaration),
      events: input<HostPorts>()(eventsInputDeclaration),
      sources: input<HostPorts>()(sourcesInputDeclaration),
    },
  })
  if (result.status !== "prepared") {
    assert.fail(JSON.stringify(result))
  }
  const scope = Effect.runSync(Scope.make())
  const exit = await Effect.runPromiseExit(Scope.provide(Layer.build(result.prepared.layer(HostRoots, { inputs })), scope))
  await Effect.runPromise(Scope.close(scope, Exit.void))
  return { exit, counts }
}

test("a construction that fails or is interrupted leaves nothing open", async () => {
  for (let index = 0; index <= 13; index += 1) {
    for (const [construction, isInterrupt] of [[dead, false], [interrupted, true]] as const) {
      const { exit, counts } = await buildWith(index, construction)
      assert.ok(Exit.isFailure(exit))
      assert.equal(Cause.hasInterruptsOnly(exit.cause), isInterrupt)
      assert.equal(counts.released, counts.acquired)
    }
  }
})
