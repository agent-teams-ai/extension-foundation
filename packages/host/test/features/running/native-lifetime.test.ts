import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { RootLease } from "../../../src/features/running/contracts/running.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { barrier, cause, installation, key, lifetime, manifest, ports, scenario, world } from "./support.ts"

test("bounded stop keeps the native scope and root until abandoned callback actually settles", async () => {
  const blocked = barrier()
  let retained = 0
  let released = 0
  const identity = Object.freeze({})
  const child: RootLease = { identity, retain: () => child, release: () => { released += 1 } }
  const root: RootLease = { identity, retain: () => { retained += 1; return child }, release: () => {} }
  const seen = world({ behaviour: () => blocked.wait() })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const calling = yield* Effect.forkChild(Effect.exit(running.invoke(key(), "slow", {}, { cause, lifetime: root, admitted: () => true })))
    yield* blocked.entered
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    assert.equal((yield* Fiber.join(stopping)).settled, false)
    assert.equal(retained, 1)
    assert.equal(released, 0)
    assert.equal(seen.released, 0)
    blocked.release()
    yield* Fiber.join(calling)
    yield* Effect.promise(() => new Promise(setImmediate))
    assert.equal(released, 1)
    assert.equal(seen.released, 1)
  }))
})

test("only the actual root capability can enter a copying hold; the same root string cannot", async () => {
  const outer = barrier()
  const held = barrier()
  let effects = 0
  const stranger: RootLease = { identity: Object.freeze({}), retain: () => stranger, release: () => {} }
  const seen = world({ behaviour: async contribution => {
    effects += 1
    if (contribution === "outer") await outer.wait()
    return contribution
  } })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const initial = yield* installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const call = yield* Effect.forkChild(running.invoke(key(), "outer", {}, { cause, lifetime, admitted: () => true }))
    yield* outer.entered
    const holding = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
      yield* running.hold(key(), 1000)
      yield* held.block
    })), { startImmediately: true })
    const deadline = (yield* Clock.currentTimeMillis) + 10
    const denied = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "stranger", {}, {
      cause: { ...cause, deadline }, lifetime: stranger, admitted: () => true,
    })))
    yield* TestClock.adjust("10 millis")
    assert.equal((yield* Fiber.join(denied)).code, "unavailable")
    assert.equal(effects, 1)
    assert.equal(yield* running.invoke(key(), "nested", {}, { cause, lifetime, admitted: () => true }), "nested")
    outer.release()
    yield* Fiber.join(call)
    yield* held.entered
    held.release()
    yield* Fiber.join(holding)
  }))
})

test("native finalization joins the same actual retirement before releasing profile storage", async () => {
  const blocked = barrier()
  const base = createMemoryStorage()
  let actualEnded = false, sessionsReleased = 0, leasesReleased = 0
  const identity = Object.freeze({})
  const child: RootLease = { identity, retain: () => child, release: () => { leasesReleased += 1 } }
  const root: RootLease = { identity, retain: () => child, release: () => {} }
  const storage = { ...base, installationSlots: { ...base.installationSlots, release: async (owner: string) => {
    assert.equal(actualEnded, true)
    assert.equal(leasesReleased, 1)
    assert.equal(seen.released, 1)
    sessionsReleased += 1
    await base.installationSlots.release(owner)
  } } }
  const seen = world({ storage, behaviour: async () => { await blocked.wait(); actualEnded = true } })
  await scenario(seen, host => Effect.gen(function* () {
    const initial = yield* host.installations.create(installation(), manifest())
    yield* host.running.start(initial, manifest(), ports)
    const calling = yield* Effect.forkChild(Effect.exit(host.running.invoke(key(), "slow", {}, { cause, lifetime: root, admitted: () => true })))
    yield* blocked.entered
    const stopping = yield* Effect.forkChild(host.running.stop(key()), { startImmediately: true })
    yield* TestClock.adjust("5 seconds")
    const bounded = yield* Fiber.join(stopping)
    assert.equal(bounded.settled, false)
    let closed = false
    const closing = yield* Effect.forkChild(host.close.pipe(Effect.tap(() => Effect.sync(() => { closed = true }))), { startImmediately: true })
    yield* TestClock.adjust("6 seconds")
    assert.equal(closed, false)
    assert.equal(sessionsReleased, 0)
    assert.equal(leasesReleased, 0)
    assert.equal(seen.released, 0)
    blocked.release()
    yield* Fiber.join(calling)
    yield* Fiber.join(closing)
    assert.equal(closed, true)
    assert.equal(sessionsReleased, 1)
    assert.equal(leasesReleased, 1)
    assert.equal(seen.released, 1)
  }))
})
