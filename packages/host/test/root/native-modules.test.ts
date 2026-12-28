import assert from "node:assert/strict"
import test from "node:test"
import { isolate, type EffectIsolated } from "@get-modular/effect/testing"
import { Cause, Deferred, Effect, Exit, Fiber } from "effect"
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
import type { InstanceFactory } from "../../src/features/plugin-instance/contracts/instance-factory.ts"
import { pluginInstanceModule } from "../../src/features/plugin-instance/composition/plugin-instance.module.ts"
import { questionsModule } from "../../src/features/questions/composition/questions.module.ts"
import { relationGraphModule } from "../../src/features/relation-graph/composition/relation-graph.module.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import { schedule } from "../../src/features/running/index.ts"
import { settingsModule } from "../../src/features/settings/composition/settings.module.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { contribution, installation, manifest, operation, ports } from "../features/plugin-instance/support.ts"
import { cause, factoryOf, key, neighbourPorts, world } from "../features/running/support.ts"

test("every Host module passes native isolation and closes before its borrowed providers", async (context) => {
  let disposals = 0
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
    const files = {
      put: async () => {},
      load: async () => {
        assert.equal(disposals, 0)
        return { run: async () => "isolated" }
      },
      remove: async () => {},
      [Symbol.dispose]: () => { disposals += 1 },
    }
    yield* Effect.addFinalizer(() => Effect.sync(files[Symbol.dispose]))
    const entry = contribution()
    const seed = manifest([entry])
    const declared = { ...seed, opens: { ...seed.opens, operations: [operation([])] } }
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
    let liveInstances = 0
    let releases = 0
    const trackedFactory: InstanceFactory = {
      create: (...args) => Effect.acquireRelease(
        Effect.sync(() => { liveInstances += 1 }),
        () => Effect.sync(() => {
          assert.equal(disposals, 0)
          liveInstances -= 1
          releases += 1
        }),
      ).pipe(Effect.andThen(factory.create(...args))),
    }
    const running = keep(yield* isolate(runningModule, {
      dependencies: { "instance-factory": trackedFactory, rights, history, diagnostics, schedule: ticks },
      live: () => liveInstances,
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
      dependencies: { installation: installation(), manifest: declared, ports, files },
    }))
    const area = yield* commands.area("TEST/native")
    assert.deepEqual(yield* area.list(), [])
    yield* running.start(installation(), declared, ports)
    assert.equal(yield* running.invoke(key(), entry.id, {}, cause), "isolated")
    assert.equal(yield* Effect.promise(() => instance.invoke(entry.id, {}, cause, new AbortController().signal)), "isolated")
    assert.equal(liveInstances, 1)
    assert.equal(opened.length, 21)
    for (const module of opened.toReversed()) {
      assert.deepEqual(yield* module.close, { complete: true, failures: [] })
    }
    assert.equal(liveInstances, 0)
    assert.equal(releases, 1)
    assert.equal(disposals, 0)
    yield* Effect.promise(() => files.load())
    assert.equal(networkCalls, 0)
    context.diagnostic(JSON.stringify({
      profile: "native-module-isolation", modules: opened.length, networkCalls, liveInstances, releases,
      borrowedFileDisposals: disposals,
    }))
  })
  await Effect.runPromise(Effect.scoped(program))
  assert.equal(disposals, 1)
})

test("native isolation rejects an extra runtime dependency on the real running module", async () => {
  const seen = world()
  const dependencies = { "instance-factory": factoryOf(seen), ...neighbourPorts(seen) }
  // @ts-expect-error running requires its other declared slots
  void isolate(runningModule, { dependencies: { "instance-factory": dependencies["instance-factory"] } })
  // @ts-expect-error an object literal may not declare an extra slot
  void isolate(runningModule, { dependencies: { ...dependencies, extra: true } })
  const malformed = { ...dependencies, extra: true }
  const failure = await Effect.runPromise(Effect.scoped(Effect.flip(isolate(runningModule, { dependencies: malformed }))))
  assert.equal(failure.code, "conformance.argument.invalid")
  assert.match(failure.message, /received dependency extra/u)
  assert.deepEqual([seen.acquired, seen.released], [0, 0])
})

for (const mode of ["complete", "incomplete"] as const) {
  test(`native isolation retains ${mode} running cleanup after interrupting its close observer`, { timeout: 10000 }, async context => {
    const started = Deferred.makeUnsafe<void>()
    const proceed = Deferred.makeUnsafe<void>()
    let cleanupRuns = 0
    let live = 0
    const seen = world({
      building: () => Effect.acquireRelease(
        Effect.sync(() => { live += 1 }),
        () => Effect.gen(function* () {
          cleanupRuns += 1
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(proceed)
          if (mode === "complete") live -= 1
        }),
      ),
    })
    const unblock = () => { Effect.runSync(Deferred.succeed(proceed, undefined)) }
    context.signal.addEventListener("abort", unblock, { once: true })
    try {
      const exit = await Effect.runPromiseExit(Effect.scoped(Effect.gen(function* () {
        const isolated = yield* isolate(runningModule, {
          dependencies: { "instance-factory": factoryOf(seen), ...neighbourPorts(seen) },
          live: () => live + seen.acquired - seen.released,
        })
        yield* isolated.instance.start(installation(), manifest([]), ports)
        const first = yield* Effect.forkChild(isolated.close)
        yield* Deferred.await(started)
        const second = mode === "complete"
          ? yield* Effect.forkChild(isolated.close, { startImmediately: true })
          : undefined
        const third = mode === "complete"
          ? yield* Effect.forkChild(isolated.close, { startImmediately: true })
          : undefined
        const interrupting = yield* Effect.forkChild(Fiber.interrupt(first), { startImmediately: true })
        const held = [live, seen.released, first.pollUnsafe(), second?.pollUnsafe(), third?.pollUnsafe()]
        yield* Deferred.succeed(proceed, undefined)
        assert.deepEqual(held, [1, 0, undefined, undefined, undefined])
        yield* Fiber.join(interrupting)
        const observer = yield* Fiber.await(first)
        assert.ok(Exit.isFailure(observer))
        assert.equal(Cause.hasInterruptsOnly(observer.cause), true)
        if (second !== undefined && third !== undefined) {
          const report = yield* Fiber.join(second)
          assert.deepEqual(report, { complete: true, failures: [] })
          assert.equal(yield* Fiber.join(third), report)
          assert.equal(yield* isolated.close, report)
        }
      })), { signal: context.signal })
      assert.deepEqual([seen.acquired, seen.released, cleanupRuns], [1, 1, 1])
      if (mode === "incomplete") {
        assert.ok(Exit.isFailure(exit))
        const error = Cause.squash(exit.cause)
        assert.ok(error instanceof Error && "code" in error)
        assert.equal(error.code, "conformance.cleanup.incomplete")
        assert.equal(live, 1)
      } else {
        assert.ok(Exit.isSuccess(exit))
        assert.equal(live, 0)
      }
    } finally {
      context.signal.removeEventListener("abort", unblock)
      unblock()
      // Reclaim the handle-free TEST token if the scripted finalizer left it behind.
      live = 0
    }
  })
}
