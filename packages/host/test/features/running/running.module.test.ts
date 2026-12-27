import assert from "node:assert/strict"
import test from "node:test"
import { isolate } from "@get-modular/effect/testing"
import { Effect, Fiber, Logger } from "effect"
import { TestClock } from "effect/testing"
import { runningModule } from "../../../src/features/running/composition/running.module.ts"
import { StartFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import { barrier, cause, factoryOf, installation, key, manifest, neighbourPorts, ports, prepareRunning, scenario, world } from "./support.ts"

test("running composes over an instance factory", async () => {
  assert.equal((await prepareRunning(world())).status, "prepared")
})

test("native isolation closes the real running module and each acquired instance once", async () => {
  const seen = world()
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const isolated = yield* isolate(runningModule, {
      dependencies: { "instance-factory": factoryOf(seen), ...neighbourPorts(seen) },
      live: () => seen.acquired - seen.released,
    })
    yield* isolated.instance.start(installation(), manifest(), ports)
    assert.equal(yield* isolated.instance.invoke(key(), "c", { input: 1 }, cause), 1)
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
    const isolated = yield* isolate(runningModule, {
      dependencies: { "instance-factory": factoryOf(seen), ...neighbourPorts(seen) },
      live: () => seen.acquired - seen.released,
    })
    const failed = yield* Effect.flip(isolated.instance.start(installation(), manifest(), ports))
    assert.equal(failed.cause, "TEST/native-build")
    assert.deepEqual([seen.acquired, seen.released], [1, 1])
    broken = false
    yield* isolated.instance.start(installation(), manifest(), ports)
    assert.deepEqual([seen.acquired, seen.released], [2, 1])
    assert.deepEqual(yield* isolated.close, { complete: true, failures: [] })
  })))
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

test("closing the module stops all plugins together, a hung one holds nobody longer than 5 seconds", async () => {
  const gate = barrier()
  const seen = world({ behaviour: () => gate.wait() })
  await scenario(seen, ({ running, close }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      yield* running.start(installation("bob/history"), manifest(), ports)
      const call = yield* Effect.forkChild(Effect.flip(running.invoke(key(), "c", {}, cause)))
      yield* gate.entered
      const closing = yield* Effect.forkChild(close, { startImmediately: true })
      assert.equal(running.status(key("bob/history")), "stopping")
      const late = yield* Effect.flip(running.start(installation("eve/new"), manifest(), ports))
      assert.equal(late.reason, "stopping")
      yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(closing)
      assert.equal((yield* Fiber.join(call)).code, "cancelled")
      assert.equal(running.status(key()), "stopped")
      gate.release()
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

test("closing the module logs what a plugin left behind, with its key", async () => {
  const logged: unknown[] = []
  const capture = Logger.make(({ message }) => {
    logged.push(message)
  })
  const seen = world({ building: () => Effect.addFinalizer(() => Effect.die(new Error("cannot release"))) })
  await scenario(seen, ({ running, close }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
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
    await scenario(seen, ({ running }) =>
      Effect.gen(function* () {
        const fibers = []
        for (let step = 0; step < 12; step += 1) {
          const pick = Math.floor(random() * 3)
          const operation: Effect.Effect<unknown, unknown> =
            pick === 0
              ? running.start(installation(), manifest(), ports)
              : pick === 1
                ? running.stop(key())
                : running.invoke(key(), "c", { input: step }, cause)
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
