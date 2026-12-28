import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { StartFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import { barrier, cause, installation, key, lifetime, manifest, ports, scenario, world } from "./support.ts"

test("a retirement capsule refuses a replacement with identical installation and generation", async () => {
  const seen = world()
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const original = yield* installations.create(installation(), manifest())
    yield* running.start(original, manifest(), ports)
    const captured = running.captureRetirement(original)
    assert.ok(captured)
    assert.equal(captured.installationId, original.installationId)
    assert.equal(running.captureRetirement({ ...original, installationId: "other" }), undefined)
    yield* running.stop(key())
    yield* running.start(original, manifest(), ports)
    assert.notEqual(running.observe(key())?.executionId, captured.executionId)
    assert.equal(captured.current(), false)
    assert.equal((yield* Effect.flip(captured.retire)).reason, "not-running")
    assert.equal(running.status(key()), "running")
    assert.equal(yield* running.invoke(key(), "still-alive", { input: 7 }, { cause, lifetime, admitted: () => true }), 7)
  }))
})

test("bounded retirement and actual drain stay bound to the original physical runtime", async () => {
  const gate = barrier()
  const seen = world({ behaviour: contribution => contribution === "slow" ? gate.wait() : Promise.resolve("new") })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const original = yield* installations.create(installation(), manifest())
    yield* running.start(original, manifest(), ports)
    const captured = running.captureRetirement(original)
    assert.ok(captured)
    const call = yield* Effect.forkChild(Effect.exit(running.invoke(key(), "slow", {}, { cause, lifetime, admitted: () => true })))
    yield* gate.entered
    const stopping = yield* Effect.forkChild(captured.retire, { startImmediately: true })
    let drained = false
    const draining = yield* Effect.forkChild(captured.drained.pipe(Effect.tap(() => Effect.sync(() => { drained = true }))))
    yield* TestClock.adjust("5 seconds")
    const bounded = yield* Fiber.join(stopping)
    assert.equal(bounded.settled, false)
    assert.equal(drained, false)
    assert.equal(running.capture(key(), { deadline: cause.deadline }), undefined)
    assert.equal(captured.current(), true)
    gate.release()
    yield* Fiber.join(call)
    assert.equal((yield* Fiber.join(draining)).settled, true)
    yield* Effect.promise(() => new Promise(setImmediate))
    yield* running.start(original, manifest(), ports)
    assert.equal(captured.current(), false)
    assert.equal(yield* captured.retire, bounded)
    assert.equal((yield* captured.drained).settled, true)
    assert.equal(running.status(key()), "running")
    assert.equal(yield* running.invoke(key(), "fresh", {}, { cause, lifetime, admitted: () => true }), "new")
  }))
})

test("inactive proof requires actual clean failed build cleanup and tracks that exact record", async () => {
  const seen = world({ building: () => Effect.fail(new StartFailed({ reason: "failed" })) })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const expected = yield* installations.create(installation(), manifest())
    const absent = running.captureInactive(expected)
    assert.ok(absent)
    yield* Effect.flip(running.start(expected, manifest(), ports))
    assert.equal(absent.current(), false)
    assert.equal(running.status(key()), "failed")
    assert.equal(seen.released, 1)
    const failed = running.captureInactive(expected)
    assert.ok(failed)
    assert.equal(failed.current(), true)
    assert.equal(running.captureInactive({ ...expected, installationId: "foreign" }), undefined)
    assert.equal(running.captureRetirement(expected), undefined)
    yield* Effect.flip(running.start(expected, manifest(), ports))
    assert.equal(failed.current(), false)
  }))
})

test("failed status with cleanup debt never proves absence", async () => {
  const seen = world({ building: () => Effect.acquireRelease(Effect.void, () => Effect.die("resource-still-owned")).pipe(
    Effect.andThen(Effect.fail(new StartFailed({ reason: "failed" })))) })
  await scenario(seen, ({ running, installations }) => Effect.gen(function* () {
    const expected = yield* installations.create(installation(), manifest())
    yield* Effect.flip(running.start(expected, manifest(), ports))
    assert.equal(running.status(key()), "failed")
    assert.equal(running.captureInactive(expected), undefined)
    assert.equal((yield* Effect.flip(running.start(expected, manifest(), ports))).reason, "stopping")
    assert.equal(seen.acquired, 1, "retry cannot replace the resource owner that still reports cleanup debt")
    const debt = yield* running.stop(key())
    assert.equal(debt.complete, false)
    assert.equal(debt.settled, true)
    assert.ok(debt.debts.length > 0)
    assert.equal(yield* running.stop(key()), debt, "reobservation returns the same failed owner report")
    assert.equal(running.status(key()), "stopping")
    assert.equal(running.captureInactive(expected), undefined)
    assert.equal((yield* Effect.flip(running.start(expected, manifest(), ports))).reason, "stopping")
    assert.equal(seen.acquired, 1)
  }))
})
