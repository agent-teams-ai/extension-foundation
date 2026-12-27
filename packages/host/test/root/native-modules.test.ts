import assert from "node:assert/strict"
import test from "node:test"
import { isolate, type EffectIsolated } from "@get-modular/effect/testing"
import { Effect } from "effect"
import { instanceFactoryModule } from "../../src/composition/instance-factory.module.ts"
import { accessModule } from "../../src/features/access/composition/access.module.ts"
import { actionsModule } from "../../src/features/actions/composition/actions.module.ts"
import { callsModule } from "../../src/features/calls/composition/calls.module.ts"
import { capabilitiesModule } from "../../src/features/capabilities/composition/capabilities.module.ts"
import { commandsModule } from "../../src/features/commands/composition/commands.module.ts"
import { diagnosticsModule } from "../../src/features/diagnostics/composition/diagnostics.module.ts"
import { grantsModule } from "../../src/features/grants/composition/grants.module.ts"
import { guardedStatesModule } from "../../src/features/guarded-states/composition/guarded-states.module.ts"
import { historyModule } from "../../src/features/history/composition/history.module.ts"
import { installationsModule } from "../../src/features/installations/composition/installations.module.ts"
import { pluginStatesModule } from "../../src/features/installations/composition/plugin-states.module.ts"
import { namesModule } from "../../src/features/names/composition/names.module.ts"
import { networkModule } from "../../src/features/network/composition/network.module.ts"
import { packagesModule } from "../../src/features/packages/composition/packages.module.ts"
import { permissionSummaryModule } from "../../src/features/permission-summary/composition/permission-summary.module.ts"
import { pluginInstanceModule } from "../../src/features/plugin-instance/composition/plugin-instance.module.ts"
import { questionsModule } from "../../src/features/questions/composition/questions.module.ts"
import { relationGraphModule } from "../../src/features/relation-graph/composition/relation-graph.module.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import { schedule } from "../../src/features/running/index.ts"
import { settingsModule } from "../../src/features/settings/composition/settings.module.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { installation, manifest, ports } from "../features/plugin-instance/support.ts"

test("every Host module passes native isolation and closes before its borrowed providers", async (context) => {
  const program = Effect.gen(function* () {
    const opened: EffectIsolated<unknown, unknown>[] = []
    const ticks = Object.freeze({ schedule })
    let networkCalls = 0
    const keep = <I, P>(module: EffectIsolated<I, P>): I => {
      opened.push(module)
      return module.instance
    }
    // This TEST graph is explicit, not a production composition or binding oracle.
    // Each provider is acquired once; the next isolate borrows its port.
    const storage = createMemoryStorage()
    const files = { put: async () => {}, load: async () => ({}), remove: async () => {} }
    const diagnostics = keep(yield* isolate(diagnosticsModule, { dependencies: {} }))
    const relationGraph = keep(yield* isolate(relationGraphModule, { dependencies: {} }))
    const rights = oneOwner("ann")
    const pluginHistory = createMemoryHistory()
    const installations = keep(yield* isolate(installationsModule, { dependencies: { storage } }))
    const pluginStates = keep(yield* isolate(pluginStatesModule, { dependencies: { storage } }))
    const grants = keep(yield* isolate(grantsModule, { dependencies: { storage } }))
    const history = keep(yield* isolate(historyModule, {
      dependencies: { "plugin-history": pluginHistory, installations, diagnostics },
    }))
    const settings = keep(yield* isolate(settingsModule, {
      dependencies: { storage, installations, "secret-store": createMemorySecrets() },
    }))
    const network = keep(yield* isolate(networkModule, { dependencies: {
      settings, allow: [],
      send: { send: async () => { networkCalls += 1; throw new Error("TEST/native network is unused") } },
    } }))
    const capabilities = keep(yield* isolate(capabilitiesModule, {
      dependencies: { "application-capabilities": { list: () => [], run: async () => null }, network },
    }))
    const questions = keep(yield* isolate(questionsModule, {
      dependencies: { storage, grants, rights, history },
    }))
    const access = keep(yield* isolate(accessModule, {
      dependencies: { rights, grants, questions, capabilities, settings, diagnostics },
    }))
    const guardedStates = keep(yield* isolate(guardedStatesModule, {
      dependencies: { "plugin-states": pluginStates, access, rights },
    }))
    const names = keep(yield* isolate(namesModule, { dependencies: { capabilities } }))
    const permissionSummary = keep(yield* isolate(permissionSummaryModule, { dependencies: { capabilities } }))
    const factory = keep(yield* isolate(instanceFactoryModule, { dependencies: { files } }))
    const running = keep(yield* isolate(runningModule, {
      dependencies: { "instance-factory": factory, rights, history, diagnostics, schedule: ticks },
    }))
    const actions = keep(yield* isolate(actionsModule, {
      dependencies: { running, access, capabilities, diagnostics, events: [], storage, history },
    }))
    const calls = keep(yield* isolate(callsModule, {
      dependencies: { access, actions, capabilities, history },
    }))
    const packages = keep(yield* isolate(packagesModule, { dependencies: { sources: [] } }))
    const commands = keep(yield* isolate(commandsModule, { dependencies: {
      installations, "plugin-states": pluginStates, running, actions, calls,
      "relation-graph": relationGraph, packages, diagnostics, files, capabilities,
      access, "guarded-states": guardedStates, settings, grants, questions, history, rights, names,
      "permission-summary": permissionSummary,
    } }))
    const instance = keep(yield* isolate(pluginInstanceModule, {
      dependencies: { installation: installation(), manifest: manifest([]), ports, files },
    }))
    const area = yield* commands.area("TEST/native")
    assert.deepEqual(yield* area.list(), [])
    assert.equal(typeof instance.invoke, "function")
    assert.equal(opened.length, 21)
    for (const module of opened.toReversed()) {
      assert.deepEqual(yield* module.close, { complete: true, failures: [] })
    }
    assert.equal(networkCalls, 0)
    context.diagnostic(JSON.stringify({ profile: "native-module-isolation", modules: opened.length, networkCalls }))
  })
  await Effect.runPromise(Effect.scoped(program))
})
