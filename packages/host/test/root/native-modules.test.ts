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
import { pluginInstanceModule } from "../../src/features/plugin-instance/composition/plugin-instance.module.ts"
import { questionsModule } from "../../src/features/questions/composition/questions.module.ts"
import { relationGraphModule } from "../../src/features/relation-graph/composition/relation-graph.module.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import { connectionsModule } from "../../src/features/connections/composition/connections.module.ts"
import { newerVersionsModule } from "../../src/features/newer-versions/composition/newer-versions.module.ts"
import { placeChoicesModule } from "../../src/features/place-choices/composition/place-choices.module.ts"
import { rootLifetimeModule } from "../../src/features/root-lifetime/composition/root-lifetime.module.ts"
import { versionChangesModule } from "../../src/features/version-changes/composition/version-changes.module.ts"
import type { InstanceFactory } from "../../src/features/plugin-instance/contracts/instance-factory.ts"
import { StartFailed } from "../../src/features/plugin-instance/contracts/errors.ts"
import {
  cause, factoryOf, installation as runningInstallation, key as runningKey, manifest as runningManifest,
  neighbourPorts, ports as runningPorts, world, type World,
} from "../features/running/support.ts"
import { schedule } from "../../src/features/running/index.ts"
import { settingsModule } from "../../src/features/settings/composition/settings.module.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { contribution, installation, manifest, operation, ports, testLifetime } from "../features/plugin-instance/support.ts"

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
      read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) },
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
    const installationOwner = yield* isolate(installationsModule, { dependencies: { storage } })
    const installations = keep(installationOwner)
    const {
      "extension-foundation/host/installation-custody": custody,
      "extension-foundation/host/installation-session": session,
      "extension-foundation/host/archive": archive,
    } = installationOwner.capabilities
    const stateOwner = yield* isolate(pluginStatesModule, { dependencies: { storage, custody } })
    const pluginStates = keep(stateOwner)
    const { "extension-foundation/host/state-sets": stateSets } = stateOwner.capabilities
    const grants = keep(yield* isolate(grantsModule, { dependencies: { storage } }))
    const rootLifetime = keep(yield* isolate(rootLifetimeModule, { dependencies: { grants, session } }))
    const history = keep(yield* isolate(historyModule, {
      dependencies: { "plugin-history": pluginHistory, installations, diagnostics },
    }))
    const settings = keep(yield* isolate(settingsModule, {
      dependencies: { storage, installations, custody, archive, "secret-store": createMemorySecrets() },
    }))
    const network = keep(yield* isolate(networkModule, { dependencies: {
      settings, allow: [],
      send: { send: async () => { networkCalls += 1; throw new Error("TEST/native network is unused") } },
    } }))
    const capabilities = keep(yield* isolate(capabilitiesModule, {
      dependencies: { "application-capabilities": { list: () => [], run: async () => null }, network },
    }))
    const questions = keep(yield* isolate(questionsModule, {
      dependencies: { storage, grants, rights, history, session },
    }))
    const access = keep(yield* isolate(accessModule, {
      dependencies: { rights, grants, questions, capabilities, settings, diagnostics },
    }))
    const guardedStates = keep(yield* isolate(guardedStatesModule, {
      dependencies: { "plugin-states": pluginStates, access, rights, grants },
    }))
    const names = keep(yield* isolate(namesModule, { dependencies: { capabilities, collections: [] } }))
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
      dependencies: { "instance-factory": trackedFactory, rights, history, diagnostics, schedule: ticks, installations, "root-lifetime": rootLifetime, "state-sets": stateSets },
      live: () => liveInstances,
    }))
    const actions = keep(yield* isolate(actionsModule, {
      dependencies: { running, access, capabilities, diagnostics, events: [], collections: [], storage, history, "root-lifetime": rootLifetime },
    }))
    const calls = keep(yield* isolate(callsModule, {
      dependencies: { access, actions, capabilities, history, "root-lifetime": rootLifetime },
    }))
    const packages = keep(yield* isolate(packagesModule, { dependencies: { sources: [] } }))
    const places = keep(yield* isolate(placeChoicesModule, { dependencies: { storage } }))
    const newer = keep(yield* isolate(newerVersionsModule, { dependencies: { packages, installations } }))
    const versions = keep(yield* isolate(versionChangesModule, { dependencies: { "state-sets": stateSets, files } }))
    const commandsOwner = yield* isolate(commandsModule, { dependencies: {
      installations, "plugin-states": pluginStates, running, actions, calls,
      "relation-graph": relationGraph, packages, diagnostics, files, capabilities,
      access, "guarded-states": guardedStates, settings, grants, questions, history, rights, names,
      "permission-summary": permissionSummary, "place-choices": places, "newer-versions": newer,
      "version-changes": versions, session, custody, archive, "state-sets": stateSets,
    } })
    const commands = keep(commandsOwner)
    keep(yield* isolate(connectionsModule, { dependencies: { commands, grants, "place-choices": places, questions } }))
    const instance = keep(yield* isolate(pluginInstanceModule, {
      dependencies: { installation: installation(), manifest: declared, ports, files },
    }))
    const current = yield* installations.create(installation(), declared)
    yield* running.start(current, declared, ports)
    const lifetime = testLifetime()
    try {
      assert.equal(yield* Effect.promise(() => instance.invoke(entry.id, { lifetime }, cause, new AbortController().signal)), "isolated")
    } finally { lifetime.release() }
    assert.equal(liveInstances, 1)
    assert.equal(opened.length, 26)
    const closed = []
    const lists: Exit.Exit<unknown, unknown>[] = []
    for (const module of opened.toReversed()) {
      // A borrowed provider must not start background work during another isolate's handle check.
      // Exercise Commands after its consumers close, then close that actual owner immediately.
      if (module === commandsOwner) {
        lists.push(yield* commands.area("TEST/native").pipe(Effect.flatMap((area) => area.list()), Effect.exit))
      }
      closed.push({ module, report: yield* module.close })
    }
    // Observe every original close before asserting; a failed diagnostic must not strand providers.
    for (const { module, report } of closed) {
      const capabilities = typeof module.capabilities === "object" && module.capabilities !== null
        ? Object.keys(module.capabilities) : ["invalid-capabilities"]
      assert.deepEqual(report, { complete: true, failures: [] }, capabilities.join(", "))
    }
    assert.equal(lists.length, 1)
    assert.deepEqual(lists.at(0), Exit.succeed([]))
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

/** Real providers are borrowed by the isolated Running module and close after it. */
const nativeRunning = (seen: World) => Effect.gen(function* () {
  const owner = yield* isolate(installationsModule, { dependencies: { storage: seen.storage } })
  const { "extension-foundation/host/installation-custody": custody } = owner.capabilities
  const states = yield* isolate(pluginStatesModule, { dependencies: { storage: seen.storage, custody } })
  const grants = yield* isolate(grantsModule, { dependencies: { storage: seen.storage } })
  const { "extension-foundation/host/installation-session": session } = owner.capabilities
  const lifetimes = yield* isolate(rootLifetimeModule, { dependencies: { grants: grants.instance, session } })
  const { "extension-foundation/host/state-sets": stateSets } = states.capabilities
  const isolated = yield* isolate(runningModule, {
    dependencies: { "instance-factory": factoryOf(seen), ...neighbourPorts(seen), installations: owner.instance,
      "state-sets": stateSets, "root-lifetime": lifetimes.instance },
    live: () => seen.acquired - seen.released,
  })
  return { isolated, installations: owner.instance, lifetimes: lifetimes.instance }
})

test("native isolation closes the real running module and each acquired instance once", async () => {
  const seen = world()
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const { isolated, installations, lifetimes } = yield* nativeRunning(seen)
    const current = yield* installations.create(runningInstallation(), runningManifest())
    yield* isolated.instance.start(current, runningManifest(), runningPorts)
    // This fresh fixture has no durable events; establish the real complete-restoration barrier.
    const events = yield* Effect.promise(() => seen.storage.list("events", { from: "", to: "\u007f" }))
    assert.deepEqual(events, [])
    yield* lifetimes.restored(current.key.area, true)
    const lifetime = yield* lifetimes.open(current.key.area, cause.root)
    assert.equal(yield* isolated.instance.invoke(runningKey(), "c", { input: 1 }, { cause, lifetime, admitted: () => true }).pipe(
      Effect.ensuring(Effect.sync(lifetime.release))), 1)
    assert.deepEqual([seen.acquired, seen.released], [1, 0])
    const report = yield* isolated.close
    assert.deepEqual(report, { complete: true, failures: [] })
    assert.equal(yield* isolated.close, report)
  })))
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("native isolation releases a partial failed build before a later successful start", async () => {
  let broken = true
  const failure = new StartFailed({ reason: "failed", cause: "TEST/native-build" })
  const seen = world({ building: () => broken ? Effect.fail(failure) : Effect.void })
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const { isolated, installations } = yield* nativeRunning(seen)
    const current = yield* installations.create(runningInstallation(), runningManifest())
    const failed = yield* Effect.flip(isolated.instance.start(current, runningManifest(), runningPorts))
    assert.equal(failed.cause, "TEST/native-build")
    assert.deepEqual([seen.acquired, seen.released], [1, 1])
    broken = false
    yield* isolated.instance.start(current, runningManifest(), runningPorts)
    assert.deepEqual([seen.acquired, seen.released], [2, 1])
    assert.deepEqual(yield* isolated.close, { complete: true, failures: [] })
  })))
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

test("native isolation rejects an extra runtime dependency on the real running module", async () => {
  const seen = world()
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const owner = yield* isolate(installationsModule, { dependencies: { storage: seen.storage } })
    const custody = owner.capabilities["extension-foundation/host/installation-custody"]
    const states = yield* isolate(pluginStatesModule, { dependencies: { storage: seen.storage, custody } })
    const grants = yield* isolate(grantsModule, { dependencies: { storage: seen.storage } })
    const session = owner.capabilities["extension-foundation/host/installation-session"]
    const lifetimes = yield* isolate(rootLifetimeModule, { dependencies: { grants: grants.instance, session } })
    const stateSets = states.capabilities["extension-foundation/host/state-sets"]
    const dependencies = { "instance-factory": factoryOf(seen), ...neighbourPorts(seen), installations: owner.instance,
      "state-sets": stateSets, "root-lifetime": lifetimes.instance }
    // @ts-expect-error running requires its other declared slots
    void isolate(runningModule, { dependencies: { "instance-factory": dependencies["instance-factory"] } })
    // @ts-expect-error an object literal may not declare an extra slot
    void isolate(runningModule, { dependencies: { ...dependencies, extra: true } })
    const malformed = { ...dependencies, extra: true }
    const failure = yield* Effect.flip(Effect.scoped(isolate(runningModule, { dependencies: malformed })))
    assert.equal(failure.code, "conformance.argument.invalid")
    assert.match(failure.message, /received dependency extra/u)
    assert.deepEqual([seen.acquired, seen.released], [0, 0])
  })))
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
        const owner = yield* isolate(installationsModule, { dependencies: { storage: seen.storage } })
        const custody = owner.capabilities["extension-foundation/host/installation-custody"]
        const states = yield* isolate(pluginStatesModule, { dependencies: { storage: seen.storage, custody } })
        const grants = yield* isolate(grantsModule, { dependencies: { storage: seen.storage } })
        const session = owner.capabilities["extension-foundation/host/installation-session"]
        const lifetimes = yield* isolate(rootLifetimeModule, { dependencies: { grants: grants.instance, session } })
        const stateSets = states.capabilities["extension-foundation/host/state-sets"]
        const isolated = yield* isolate(runningModule, {
          dependencies: { "instance-factory": factoryOf(seen), ...neighbourPorts(seen), installations: owner.instance,
            "state-sets": stateSets, "root-lifetime": lifetimes.instance },
          live: () => live + seen.acquired - seen.released,
        })
        const current = yield* owner.instance.create(installation(), manifest([]))
        yield* isolated.instance.start(current, manifest([]), ports)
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

