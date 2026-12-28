import { selectionStore } from "../../../src/features/running/composition/selection-store.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { openRuntime } from "../../../src/features/running/adapters/runtime.ts"
import { openInstanceOwner } from "../../../src/features/running/adapters/instance-owner.ts"
import { failures } from "../../../src/features/running/composition/failures.ts"
import type { Build, PluginInstance, PluginRuntime } from "../../../src/features/running/application/ports/instance.ts"
import type { CapturedCall, RootLease } from "../../../src/features/running/application/ports/invocation.ts"
import { barrier, cause, installation, manifest, scenario, world } from "./support.ts"

for (const wait of ["before-entry", "before-grandchild"]) {
test(`accepted long capture outlives its actual parent (${wait})`, async () => {
  await scenario(world(), ({ installations }) => Effect.gen(function* () {
    const context = yield* Effect.context()
    const run = Effect.runPromiseWith(context)
    const identity = Object.freeze({})
    let children = 0
    const lease = (parent = false): RootLease => {
      let live = true
      return { identity, retain: () => { assert.ok(live); children += 1; return lease() },
        release: () => { assert.ok(live); live = false; if (!parent) children -= 1 } }
    }
    const root = lease(true)
    const history = barrier()
    const capturedReady = Promise.withResolvers<void>()
    const parentRawDone = Promise.withResolvers<void>()
    const deadline = (yield* Clock.currentTimeMillis) + 300_000
    const value = yield* installations.create(installation(), manifest())
    let runtime: PluginRuntime
    let captured: CapturedCall | undefined
    let longLease: RootLease | undefined
    let released = 0
    const effects: string[] = []
    const instance: PluginInstance = { invoke: async (name, invocation) => {
      effects.push(name)
      if (name === "outer") {
        longLease = invocation.lifetime.retain()
        captured = runtime.capture(deadline, longLease)
        assert.ok(captured)
        capturedReady.resolve()
        await run(Effect.sleep("10 seconds"))
        parentRawDone.resolve()
        return "outer raw settled"
      }
      if (name === "inner") {
        if (wait === "before-grandchild") await history.wait()
        return run(runtime.call("grandchild", {}, cause, {
        signal: new AbortController().signal, admitted: () => true, lifetime: invocation.lifetime,
        }))
      }
      return name
    } }
    const build: Build = Effect.acquireRelease(Effect.succeed(instance), () => Effect.sync(() => { released += 1 }))
    const openOwner = (next: Build) => openInstanceOwner(next, context, failures)
    const owner = openOwner(build)
    const initial = yield* Effect.promise(owner.prepare)
    runtime = openRuntime({ value, domainId: value.domainId, generationId: value.generationId,
      headRevision: value.headRevision, basis: value.basis, digest: value.digest, instance: initial, owner, build,
      abandoned: new Set(), context, failures, installations: selectionStore(installations), openOwner })
    const outer = yield* Effect.forkChild(runtime.call("outer", {}, cause, {
      signal: new AbortController().signal, admitted: () => true, lifetime: root,
    }))
    yield* Effect.promise(() => capturedReady.promise)
    const held = captured
    const heldRoot = longLease
    assert.ok(held && heldRoot)
    assert.equal(held.installationId, value.installationId)
    assert.equal(Object.isFrozen(held), true)
    const invocation = held("inner", {}, {
      cause, lifetime: heldRoot, admitted: () => true,
    })
    const inner = yield* Effect.forkChild(wait === "before-entry" ? history.block.pipe(Effect.andThen(invocation)) : invocation,
      { startImmediately: true })
    yield* history.entered
    yield* TestClock.adjust("11 seconds")
    yield* Effect.promise(() => parentRawDone.promise)
    yield* Effect.promise(() => new Promise(setImmediate))
    assert.equal(held.current(), true)
    assert.equal(released, 0)
    history.release()
    assert.equal(yield* Fiber.join(inner), "grandchild")
    const keepHeld = barrier()
    let drainedBeforeRelease = false
    const holding = yield* Effect.forkChild(Effect.scoped(runtime.hold(100).pipe(Effect.flatMap(drained => {
      assert.equal(drained, true)
      drainedBeforeRelease = true
      return keepHeld.block
    }))), { startImmediately: true })
    yield* Effect.yieldNow
    assert.equal(drainedBeforeRelease, false)
    yield* held.release
    assert.equal(held.current(), false)
    assert.equal(runtime.capture(deadline, heldRoot), undefined)
    assert.equal((yield* Effect.flip(held("late", {}, { cause, lifetime: heldRoot, admitted: () => true }))).code, "unavailable")
    heldRoot.release()
    assert.equal(yield* Fiber.join(outer), "outer raw settled")
    yield* keepHeld.entered
    keepHeld.release()
    yield* Fiber.join(holding)
    assert.equal(children, 0)
    assert.deepEqual(effects, ["outer", "inner", "grandchild"])
    assert.equal((yield* Effect.promise(runtime.close)).complete, true)
    assert.equal(released, 1)
    root.release()
  }))
})
}
