import type { AssetDelivery } from "../../src/features/connections/index.ts"
import { schedule } from "../../src/features/running/index.ts"
import { nodeTransport, systemResolve } from "../../src/features/network/adapters/node-request.ts"
import type { Connections } from "../../src/features/connections/contracts/connections.ts"
import { versionChangesDeclaration } from "../../src/features/version-changes/composition/version-changes.declaration.ts"
import { versionChangesModule } from "../../src/features/version-changes/composition/version-changes.module.ts"
import type { VersionChangesPorts } from "../../src/features/version-changes/composition/version-changes.contracts.ts"
import { newerVersionsDeclaration } from "../../src/features/newer-versions/composition/newer-versions.declaration.ts"
import { newerVersionsModule } from "../../src/features/newer-versions/composition/newer-versions.module.ts"
import type { NewerVersionsPorts } from "../../src/features/newer-versions/composition/newer-versions.contracts.ts"
import type { PlaceChoicesPorts } from "../../src/features/place-choices/composition/place-choices.contracts.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { effectFor, implement, type EffectAssembly } from "@get-modular/effect"
import { smoke } from "@get-modular/effect/testing"
import { Cause, Effect, Exit, Layer, Scope } from "effect"
import { instanceFactoryModule } from "../../src/composition/instance-factory.module.ts"
import {
  capabilitiesInputDeclaration, collectionsInputDeclaration, eventsInputDeclaration, filesInputDeclaration, historyInputDeclaration,
  networkAllowInputDeclaration, rightsInputDeclaration, secretsInputDeclaration, sourcesInputDeclaration,
  storageInputDeclaration, networkSendInputDeclaration, scheduleInputDeclaration,
} from "../../src/composition/host-inputs.declaration.ts"
import { hostInputs } from "../../src/composition/host.inputs.ts"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import type { HostPorts } from "../../src/composition/host.root.ts"
import { instanceFactoryDeclaration } from "../../src/composition/instance-factory.declaration.ts"
import { accessDeclaration } from "../../src/features/access/composition/access.declaration.ts"
import type { Access } from "../../src/features/access/contracts/access.ts"
import { actionsDeclaration } from "../../src/features/actions/composition/actions.declaration.ts"
import { actionsModule } from "../../src/features/actions/composition/actions.module.ts"
import { callsDeclaration } from "../../src/features/calls/composition/calls.declaration.ts"
import { callsModule } from "../../src/features/calls/composition/calls.module.ts"
import { placeChoicesDeclaration } from "../../src/features/place-choices/composition/place-choices.declaration.ts"
import { placeChoicesModule } from "../../src/features/place-choices/composition/place-choices.module.ts"
import { commandsDeclaration } from "../../src/features/commands/composition/commands.declaration.ts"
import { commandsModule } from "../../src/features/commands/composition/commands.module.ts"
import { connectionsDeclaration } from "../../src/features/connections/composition/connections.declaration.ts"
import { connectionsModule } from "../../src/features/connections/composition/connections.module.ts"
import type { ConnectionsPorts } from "../../src/features/connections/composition/connections.contracts.ts"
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
import { rootLifetimeDeclaration } from "../../src/features/root-lifetime/composition/root-lifetime.declaration.ts"
import { rootLifetimeModule } from "../../src/features/root-lifetime/composition/root-lifetime.module.ts"
import type { RootLifetimePorts } from "../../src/features/root-lifetime/composition/root-lifetime.contracts.ts"
import { runningDeclaration } from "../../src/features/running/composition/running.declaration.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import { historyDeclaration } from "../../src/features/history/composition/history.declaration.ts"
import { historyModule } from "../../src/features/history/composition/history.module.ts"
import type { HistoryPorts } from "../../src/features/history/composition/history.contracts.ts"
import { capabilitiesDeclaration } from "../../src/features/capabilities/composition/capabilities.declaration.ts"
import { capabilitiesModule } from "../../src/features/capabilities/composition/capabilities.module.ts"
import { grantsDeclaration } from "../../src/features/grants/composition/grants.declaration.ts"
import { grantsModule } from "../../src/features/grants/composition/grants.module.ts"
import { guardedStatesDeclaration } from "../../src/features/guarded-states/composition/guarded-states.declaration.ts"
import { guardedStatesModule } from "../../src/features/guarded-states/composition/guarded-states.module.ts"
import { namesDeclaration } from "../../src/features/names/composition/names.declaration.ts"
import { namesModule } from "../../src/features/names/composition/names.module.ts"
import { networkDeclaration } from "../../src/features/network/composition/network.declaration.ts"
import { networkModule } from "../../src/features/network/composition/network.module.ts"
import { permissionSummaryDeclaration } from "../../src/features/permission-summary/composition/permission-summary.declaration.ts"
import { permissionSummaryModule } from "../../src/features/permission-summary/composition/permission-summary.module.ts"
import { questionsDeclaration } from "../../src/features/questions/composition/questions.declaration.ts"
import { questionsModule } from "../../src/features/questions/composition/questions.module.ts"
import { settingsDeclaration } from "../../src/features/settings/composition/settings.declaration.ts"
import { settingsModule } from "../../src/features/settings/composition/settings.module.ts"
import type { CapabilitiesPorts } from "../../src/features/capabilities/composition/capabilities.contracts.ts"
import type { GrantsPorts } from "../../src/features/grants/composition/grants.contracts.ts"
import type { GuardedStatesPorts } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import type { NamesPorts } from "../../src/features/names/composition/names.contracts.ts"
import type { NetworkPorts } from "../../src/features/network/composition/network.contracts.ts"
import type { PermissionSummaryPorts } from "../../src/features/permission-summary/composition/permission-summary.contracts.ts"
import type { QuestionsPorts } from "../../src/features/questions/composition/questions.contracts.ts"
import type { SettingsPorts } from "../../src/features/settings/composition/settings.contracts.ts"
import { openAccess } from "../composition/doubles.ts"
import type { AccessDecisionPorts as AccessPorts } from "../../src/features/access/composition/access.contracts.ts"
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
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage, createMemoryStorageBacking } from "../../src/testing.ts"
import { hostBindings } from "../bindings/index.ts"
import { checkBindings } from "../bindings/wiring.ts"

const declarations = [
  versionChangesDeclaration, newerVersionsDeclaration,
  placeChoicesDeclaration, accessDeclaration, actionsDeclaration, callsDeclaration, capabilitiesDeclaration, commandsDeclaration, connectionsDeclaration,
  diagnosticsDeclaration, grantsDeclaration, guardedStatesDeclaration, historyDeclaration, installationsDeclaration,
  instanceFactoryDeclaration, namesDeclaration, networkDeclaration, packagesDeclaration, permissionSummaryDeclaration,
  pluginStatesDeclaration, questionsDeclaration, relationGraphDeclaration, runningDeclaration, settingsDeclaration, rootLifetimeDeclaration,
  capabilitiesInputDeclaration, collectionsInputDeclaration, eventsInputDeclaration, filesInputDeclaration, historyInputDeclaration,
  networkAllowInputDeclaration, rightsInputDeclaration, secretsInputDeclaration, sourcesInputDeclaration,
  storageInputDeclaration, networkSendInputDeclaration, scheduleInputDeclaration,
]

const inputs = () => ({
  schedule: { "extension-foundation/host/schedule-source": Object.freeze({ schedule }) },
  collections: { "extension-foundation/host/application-collections": [] },
  networkSend: { "extension-foundation/host/network-send": Object.freeze({ send: nodeTransport({ resolve: systemResolve }) }) },
  storage: { "extension-foundation/host/storage": createMemoryStorage() },
  files: { "extension-foundation/host/files": { put: async () => {}, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) }, load: async () => ({}), remove: async () => {} } },
  capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
  events: { "extension-foundation/host/application-events": [] },
  sources: { "extension-foundation/host/package-sources": [] },
  networkAllow: { "extension-foundation/host/network-allow": [] },
  rights: { "extension-foundation/host/rights": oneOwner("ann") },
  history: { "extension-foundation/host/plugin-history": createMemoryHistory() },
  secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
})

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
    roots: ["extension-foundation/host/commands/default", "extension-foundation/host/connections/default"],
    // The root provides it to the application, no module of the Host consumes it.
    unused: { "extension-foundation/host/connections": "extension-foundation/host/connections/default" },
  })
})

test("native Host Scope releases its storage writer before a fresh handle acquires it", async () => {
  const result = await composed()
  const backing = createMemoryStorageBacking()
  const first = createMemoryStorage(backing), second = createMemoryStorage(backing)
  const make = (storage: typeof first) => result.prepared.layer(HostRoots, { inputs: {
    ...inputs(), storage: { "extension-foundation/host/storage": storage },
  } })
  const scope = Effect.runSync(Scope.make())
  const nextScope = Effect.runSync(Scope.make())
  try {
    await Effect.runPromise(Scope.provide(Layer.build(make(first)), scope))
    await assert.rejects(second.installationSlots.claim(), /already open/)
    await Effect.runPromise(Scope.close(scope, Exit.void))
    await assert.rejects(first.installationSlots.claim(), /fenced/)
    await Effect.runPromise(Scope.provide(Layer.build(make(second)), nextScope))
    assert.equal((await second.installationSlots.session()).exclusive, true)
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void))
    await Effect.runPromise(Scope.close(nextScope, Exit.void))
  }
})

test("native smoke builds the actual Host root under failure, defect and interruption", async (context) => {
  let inputBuilds = 0
  const preparations = new Set<unknown>()
  const steps = await Effect.runPromise(smoke({
    compose: async (api: EffectAssembly<HostPorts>) => {
      const result = await prepareHost({
        prepare: async (input) => {
          const prepared = await api.prepare(input)
          preparations.add(prepared)
          return prepared
        },
      })
      assert.ok(preparations.has(result))
      return result
    },
    // Each attempt needs a fresh handle after its predecessor's Scope closes.
    get inputs() { inputBuilds += 1; return inputs() },
  }))
  assert.equal(inputBuilds, steps.length)
  assert.equal(preparations.size, 1)
  const inputIds = new Set<string>([
    storageInputDeclaration, filesInputDeclaration, capabilitiesInputDeclaration, collectionsInputDeclaration,
    eventsInputDeclaration, sourcesInputDeclaration, networkAllowInputDeclaration,
    rightsInputDeclaration, historyInputDeclaration, secretsInputDeclaration,
    networkSendInputDeclaration, scheduleInputDeclaration,
  ].map(({ implementationId }) => implementationId))
  const modules = declarations.filter(({ implementationId }) => !inputIds.has(implementationId))
  assert.equal(inputIds.size, 12)
  assert.equal(modules.length, 25)
  assert.equal(steps.length, 76)
  assert.deepEqual(steps.filter(({ inject }) => inject === "none"), [{ inject: "none" }])
  assert.ok(steps.every(({ problem }) => problem === undefined))
  context.diagnostic(JSON.stringify({ profile: "native-host-smoke", borrowedInputs: inputIds.size, entries: modules.length, steps: steps.length }))
  for (const { implementationId } of modules) {
    assert.deepEqual(steps.filter(({ at }) => at === implementationId).map(({ inject }) => inject),
      ["fail", "die", "interrupt"])
  }
})

test("native smoke rejects Host preparation from another API", async () => {
  const failure = await Effect.runPromise(Effect.flip(smoke({ compose: (_api: EffectAssembly<HostPorts>) => prepareHost(), inputs: inputs() })))
  assert.equal(failure.code, "conformance.smoke.failed")
  assert.match(failure.message, /preparation its api did not produce/u)
})

test("native smoke rejects a Host target outside its prepared root", async () => {
  const target = "extension-foundation/host/unknown-implementation"
  const failure = await Effect.runPromise(Effect.flip(smoke({ compose: prepareHost, inputs: inputs(), at: [target] })))
  assert.equal(failure.code, "conformance.argument.invalid")
  assert.ok(failure.message.includes(target))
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
  used("connections", "commands")
  used("commands", "actions")
  used("commands", "running")
  used("calls", "actions")
  used("actions", "running")
  used("calls", "history")
  used("running", "history")
  used("history", "installations")
  used("actions", "access")
  used("calls", "access")
  used("access", "questions")
  used("questions", "history")
  used("actions", "root-lifetime")
  used("calls", "root-lifetime")
  used("running", "root-lifetime")
  used("root-lifetime", "grants")
  used("root-lifetime", "installations")
})

// Every module in turn fails or is interrupted while it is built: what was acquired is released.
const interrupted = Effect.interrupt
const dead = Effect.die(new Error("broken"))

// The root must keep the type of its instance, although this construction never answers.
const answering = (construction: Effect.Effect<never>): Effect.Effect<{
  readonly instance: Commands
  readonly capabilities: { readonly "extension-foundation/host/commands": Commands }
}> => construction

const answeringConnection = (construction: Effect.Effect<never>): Effect.Effect<{
  readonly instance: Connections<AssetDelivery>
  readonly capabilities: { readonly "extension-foundation/host/connections": Connections<AssetDelivery> }
}> => construction

const chosenModules = (index: number, construction: Effect.Effect<never>) =>
  [
    index === 24 ? implement<PlaceChoicesPorts>()(placeChoicesDeclaration, () => construction) : placeChoicesModule,
    index === 0 ? implement<ActionsPorts>()(actionsDeclaration, () => construction) : actionsModule,
    index === 1 ? implement<CallsPorts>()(callsDeclaration, () => construction) : callsModule,
    index === 2 ? implement<CapabilitiesPorts>()(capabilitiesDeclaration, () => construction) : capabilitiesModule,
    index === 3 ? implement<DiagnosticsPorts>()(diagnosticsDeclaration, () => construction) : diagnosticsModule,
    index === 4 ? implement<GrantsPorts>()(grantsDeclaration, () => construction) : grantsModule,
    index === 5 ? implement<GuardedStatesPorts>()(guardedStatesDeclaration, () => construction) : guardedStatesModule,
    index === 6 ? implement<HistoryPorts>()(historyDeclaration, () => construction) : historyModule,
    index === 7 ? implement<InstallationsPorts>()(installationsDeclaration, () => construction) : installationsModule,
    index === 8 ? implement<InstallationsPorts>()(pluginStatesDeclaration, () => construction) : pluginStatesModule,
    index === 9 ? implement<InstanceFactoryPorts>()(instanceFactoryDeclaration, () => construction) : instanceFactoryModule,
    index === 10 ? implement<NamesPorts>()(namesDeclaration, () => construction) : namesModule,
    index === 11 ? implement<NetworkPorts>()(networkDeclaration, () => construction) : networkModule,
    index === 12 ? implement<PackagesPorts>()(packagesDeclaration, () => construction) : packagesModule,
    index === 13 ? implement<PermissionSummaryPorts>()(permissionSummaryDeclaration, () => construction) : permissionSummaryModule,
    index === 14 ? implement<QuestionsPorts>()(questionsDeclaration, () => construction) : questionsModule,
    index === 15 ? implement<RelationGraphPorts>()(relationGraphDeclaration, () => construction) : relationGraphModule,
    index === 16 ? implement<RunningPorts>()(runningDeclaration, () => construction) : runningModule,
    index === 17 ? implement<SettingsPorts>()(settingsDeclaration, () => construction) : settingsModule,
    index === 18 ? implement<CommandsPorts>()(commandsDeclaration, () => answering(construction)) : commandsModule,
    index === 20 ? implement<RootLifetimePorts>()(rootLifetimeDeclaration, () => construction) : rootLifetimeModule,
    index === 19 ? implement<ConnectionsPorts>()(connectionsDeclaration, () => answeringConnection(construction)) : connectionsModule,
    index === 22 ? implement<VersionChangesPorts>()(versionChangesDeclaration, () => construction) : versionChangesModule,
    index === 23 ? implement<NewerVersionsPorts>()(newerVersionsDeclaration, () => construction) : newerVersionsModule,
  ] as const

async function buildWith(index: number, construction: Effect.Effect<never>) {
  const counts = { acquired: 0, released: 0 }
  const given: Access = openAccess
  const access = index === 21
    ? implement<AccessPorts>()(accessDeclaration, () => construction)
    : implement<AccessPorts>()(accessDeclaration, () =>
      Effect.acquireRelease(
        Effect.sync(() => {
          counts.acquired += 1
          return { instance: given, capabilities: { "extension-foundation/host/access": given } }
        }),
        () => Effect.sync(() => void (counts.released += 1)),
      ))
  const chosen = chosenModules(index, construction)
  const commands = chosen[19]
  const result = await effectFor<HostPorts>().prepare({
    profileId: "test/host",
    modules: [...chosen, access],
    roots: { commands, connections: chosen[21] },
    inputs: hostInputs,
  })
  if (result.status !== "prepared") {
    assert.fail(JSON.stringify(result))
  }
  const scope = Effect.runSync(Scope.make())
  const exit = await Effect.runPromiseExit(Scope.provide(Layer.build(result.prepared.layer(HostRoots, { inputs: inputs() })), scope))
  await Effect.runPromise(Scope.close(scope, Exit.void))
  return { exit, counts }
}

test("a construction that fails or is interrupted leaves nothing open", async () => {
  for (let index = 0; index <= 24; index += 1) {
    for (const [construction, isInterrupt] of [[dead, false], [interrupted, true]] as const) {
      const { exit, counts } = await buildWith(index, construction)
      assert.ok(Exit.isFailure(exit))
      assert.equal(Cause.hasInterruptsOnly(exit.cause), isInterrupt)
      assert.equal(counts.released, counts.acquired)
    }
  }
})
