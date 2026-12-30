import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber, Logger } from "effect"
import { TestClock } from "effect/testing"
import { barrier, cause, lifetime, installation, key, manifest, ports, prepareRunning, scenario, world } from "./support.ts"

test("running composes over an instance factory", async () => {
  assert.equal((await prepareRunning(world())).status, "prepared")
})

test("native module close stops all plugins together and retains the hung callback until actual completion", async () => {
  const gate = barrier()
  const seen = world({ behaviour: () => gate.wait() })
  await scenario(seen, ({ running, installations, close }) =>
    Effect.gen(function* () {
      const siblingManifest = { ...manifest(), id: "bob/history" }
      const sibling = yield* installations.create(installation("bob/history"), siblingManifest)
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      yield* running.start(sibling, siblingManifest, ports)
      const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "c", {}, { cause, admitted: () => true, lifetime })))
      yield* gate.entered
      let closed = false
      const closing = yield* Effect.forkChild(close.pipe(Effect.tap(() => Effect.sync(() => { closed = true }))), { startImmediately: true })
      assert.equal(running.status(key("bob/history")), "stopping")
      const late = yield* Effect.flip(running.start(installation("eve/new"), manifest(), ports))
      assert.equal(late.reason, "stopping")
      yield* TestClock.adjust("5 seconds")
      assert.equal(closed, false)
      assert.equal((yield* Fiber.join(call)).code, "cancelled")
      assert.equal(running.status(key()), "stopping")
      assert.equal(seen.released, 1)
      gate.release()
      yield* Fiber.join(closing)
      assert.equal(closed, true)
      yield* Effect.promise(() => new Promise(setImmediate))
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
  )
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

test("closing the module logs what a plugin left behind, with its key", async () => {
  const logged: unknown[] = []
  const capture = Logger.make(({ message }) => {
    logged.push(message)
  })
  const seen = world({ building: () => Effect.addFinalizer(() => Effect.die(new Error("cannot release"))) })
  await scenario(seen, ({ running, installations, close }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      yield* close.pipe(Effect.provide(Logger.layer([capture])))
    }),
  )
  const [text, detail] = Array.isArray(logged[0]) ? logged[0] : []
  assert.equal(text, "plugin stopped with debts")
  assert.deepEqual([Reflect.get(Object(detail), "area"), Reflect.get(Object(detail), "plugin")], ["w1", "acme/projects"])
  assert.equal(Reflect.get(Object(detail), "debts").length, 1)
})

// A recorded seed: a failing ordering is repeated by the same number.
const SEED = 20_261_225
const randomFrom = (seed: number) => () => {
  seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
  return seed / 2 ** 32
}

test("100 orderings of start, stop and invoke leave nothing open", async () => {
  const random = randomFrom(SEED)
  let acquired = 0
  for (let round = 0; round < 100; round += 1) {
    const seen = world({ behaviour: async (_c, invocation) => invocation.input })
    await scenario(seen, ({ running, installations }) =>
      Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
        const fibers = []
        for (let step = 0; step < 12; step += 1) {
          const pick = Math.floor(random() * 3)
          const operation: Effect.Effect<unknown, unknown> =
            pick === 0
              ? running.start(initial, manifest(), ports)
              : pick === 1
                ? running.stop(key())
                : running.invoke(key(), "c", { input: step }, { cause, admitted: () => true, lifetime })
          fibers.push(yield* Effect.forkChild(Effect.asVoid(Effect.exit(operation)), { startImmediately: random() < 0.5 }))
          if (random() < 0.3) {
            yield* Effect.yieldNow
          }
        }
        yield* Fiber.joinAll(fibers)
        // Checked before the Host closes: `stop` alone must leave nothing.
        yield* running.stop(key())
        assert.equal(seen.acquired, seen.released, `seed ${SEED}, round ${round}`)
      }),
    )
    acquired += seen.acquired
  }
  assert.ok(acquired > 0)
})
