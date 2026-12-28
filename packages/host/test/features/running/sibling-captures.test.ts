import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { CapturedInvocation, RootLease, Running } from "../../../src/features/running/contracts/running.ts"
import { barrier, cause, installation, key, manifest, ports, scenario, world } from "./support.ts"

test("sibling capture expiry is independent and stop retains an admitted sibling until actual drain", async () => {
  const identity = Object.freeze({})
  let children = 0
  const lease = (parent = false): RootLease => {
    let live = true
    return { identity, retain: () => { assert.ok(live); children += 1; return lease() },
      release: () => { assert.ok(live); live = false; if (!parent) children -= 1 } }
  }
  const root = lease(true)
  const rawDone = Promise.withResolvers<void>()
  const slow = barrier()
  let running: Running | undefined
  let deadline = 0
  let shorter: CapturedInvocation | undefined
  let longer: CapturedInvocation | undefined
  let shortRoot: RootLease | undefined
  let longRoot: RootLease | undefined
  const effects: string[] = []
  const seen = world({ behaviour: async (name, invocation) => {
    effects.push(name)
    if (name === "outer") {
      assert.ok(running)
      shortRoot = invocation.lifetime.retain()
      longRoot = invocation.lifetime.retain()
      shorter = running.capture(key(), { deadline: deadline + 10, lifetime: shortRoot })
      longer = running.capture(key(), { deadline: deadline + 10_000, lifetime: longRoot })
      assert.ok(shorter && longer)
      rawDone.resolve()
      return "outer settled"
    }
    await slow.wait()
    return "sibling settled"
  } })
  await scenario(seen, host => Effect.gen(function* () {
    running = host.running
    deadline = yield* Clock.currentTimeMillis
    const initial = yield* host.installations.create(installation(), manifest())
    yield* running.start(initial, manifest(), ports)
    const outer = yield* Effect.forkChild(Effect.exit(running.invoke(key(), "outer", {}, { cause, lifetime: root, admitted: () => true })))
    yield* Effect.promise(() => rawDone.promise)
    yield* Effect.promise(() => new Promise(setImmediate))
    root.release()
    const first = shorter
    const second = longer
    const firstRoot = shortRoot
    const secondRoot = longRoot
    assert.ok(first && second && firstRoot && secondRoot)
    assert.equal(first.current(), true)
    assert.equal(second.current(), true)
    yield* TestClock.adjust("10 millis")
    assert.equal(first.current(), false)
    assert.equal(second.current(), true)
    assert.equal((yield* Effect.flip(first("expired", {}, { cause, lifetime: firstRoot, admitted: () => true }))).code, "unavailable")
    firstRoot.release()
    const admitted = yield* Effect.forkChild(Effect.exit(second("sibling", {}, { cause, lifetime: secondRoot, admitted: () => true })))
    yield* slow.entered
    const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
    assert.equal(running.capture(key(), { deadline: deadline + 10_000, lifetime: secondRoot }), undefined)
    assert.equal(second.current(), false)
    assert.equal((yield* Effect.flip(second("late", {}, { cause, lifetime: secondRoot, admitted: () => true }))).code, "unavailable")
    yield* TestClock.adjust("5 seconds")
    const report = yield* Fiber.join(stopping)
    assert.equal(report.complete, false)
    assert.equal(report.settled, false)
    assert.equal(seen.released, 0)
    assert.ok(children > 0)
    slow.release()
    yield* Fiber.join(admitted)
    yield* Fiber.join(outer)
    yield* Effect.promise(() => new Promise(setImmediate))
    secondRoot.release()
    yield* first.release
    yield* second.release
    assert.equal(children, 0)
    assert.equal(seen.released, 1)
    assert.equal(running.status(key()), "stopped")
    assert.deepEqual(effects, ["outer", "sibling"])
  }))
})
