import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import type { Cause } from "../../../src/features/plugin-instance/index.ts"
import { barrier, every, installation, key, manifest, ports, scenario, world } from "./support.ts"

const minutes = (count: number) => count * 60_000

test("the first run comes after one interval, errors do not stop it, stop does", async () => {
  const runs: Cause[] = []
  const seen = world({
    behaviour: async (_c, _i, why) => {
      runs.push(why)
      throw new CallFailed({ code: "failed", retry: "never" })
    },
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1h")]))
      yield* running.start(initial, manifest([every("1h")]), ports)
      yield* TestClock.adjust("59 minutes")
      assert.equal(runs.length, 0)
      yield* TestClock.adjust("1 minute")
      assert.equal(runs.length, 1)
      yield* TestClock.adjust("2 hours")
      assert.equal(runs.length, 3)
      yield* running.stop(key())
      yield* TestClock.adjust("5 hours")
      assert.equal(runs.length, 3)
    }),
  )
  const [first, second] = runs
  assert.ok(first !== undefined && second !== undefined)
  assert.equal(first.root, first.activity)
  assert.notEqual(first.activity, second.activity)
  assert.equal(first.depth, 0)
  assert.equal(first.deadline, minutes(60) + minutes(5))
  assert.deepEqual(first.subject, installation().runsAs)
})

test("runs do not overlap, a missed run is not caught up and the deadline interrupts a run", async () => {
  const gate = barrier()
  let started = 0
  let aborted = 0
  const seen = world({
    behaviour: async (_c, _i, _why, signal) => {
      started += 1
      signal.addEventListener("abort", () => {
        aborted += 1
        gate.release()
      })
      await gate.wait()
    },
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("1 minute")
      assert.equal(started, 1)
      // Five minutes of one run: no second run beside it, then the deadline interrupts it.
      yield* TestClock.adjust("4 minutes")
      assert.deepEqual([started, aborted], [1, 0])
      yield* TestClock.adjust("1 minute")
      assert.deepEqual([started, aborted], [1, 1])
      yield* TestClock.adjust("1 minute")
      assert.equal(started, 2)
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
  )
})

test("every contribution on the schedule runs on its own interval", async () => {
  const runs: string[] = []
  const seen = world({
    behaviour: async (contribution) => {
      runs.push(contribution)
    },
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m", "a"), every("1d", "b")]))
      yield* running.start(initial, manifest([every("1m", "a"), every("1d", "b")]), ports)
      yield* TestClock.adjust("1 minute")
      assert.deepEqual(runs, ["a"])
    }),
  )
})

test("a run that fails with `unavailable` does not end the schedule", async () => {
  let runs = 0
  const seen = world({
    behaviour: async () => {
      runs += 1
      throw new CallFailed({ code: "unavailable", retry: "never" })
    },
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("3 minutes")
      assert.equal(runs, 3)
    }),
  )
})
