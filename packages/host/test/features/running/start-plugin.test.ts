import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { StartFailed } from "../../../src/features/plugin-instance/index.ts"
import { barrier, cause, every, failed, installation, key, manifest, ports, scenario, world } from "./support.ts"

const clean = { complete: true, settled: true, debts: [] }
const reasonOf = (effect: Effect.Effect<void, StartFailed>) =>
  effect.pipe(
    Effect.as("started"),
    Effect.catch((error) => Effect.succeed(error.reason)),
  )

test("start runs a plugin; a second start of it is refused", async () => {
  const seen = world()
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      assert.equal(running.status(key()), "stopped")
      yield* running.start(installation(), manifest(), ports)
      assert.equal(running.status(key()), "running")
      assert.equal(yield* reasonOf(running.start(installation(), manifest(), ports)), "already-running")
      assert.equal(yield* running.invoke(key(), "c", { input: 1 }, cause), 1)
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("a build failure leaves the plugin failed with its Scope closed, and it can start again", async () => {
  let fail = true
  const seen = world({
    building: () => (fail ? Effect.fail(new StartFailed({ reason: "failed", cause: "boom" })) : Effect.void),
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(running.start(installation(), manifest(), ports))
      assert.equal(error.reason, "failed")
      assert.equal(error.cause, "boom")
      assert.equal(running.status(key()), "failed")
      assert.deepEqual([seen.acquired, seen.released], [1, 1])
      assert.deepEqual(yield* running.stop(key()), clean)
      assert.equal(running.status(key()), "failed")
      fail = false
      yield* running.start(installation(), manifest(), ports)
      assert.equal(running.status(key()), "running")
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

test("a defect of the build and a bad schedule are reported as failed", async () => {
  const seen = world({ building: () => Effect.die(new Error("defect")) })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      assert.equal(yield* reasonOf(running.start(installation(), manifest(), ports)), "failed")
      for (const bad of ["0h", "1s", "10000m", "h", ""]) {
        assert.equal(yield* reasonOf(running.start(installation(), manifest([every(bad)]), ports)), "failed", bad)
      }
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("start during start is refused and the first one is not affected", async () => {
  const gate = barrier()
  const seen = world({ building: () => gate.block })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(running.start(installation(), manifest(), ports))
      yield* gate.entered
      assert.equal(running.status(key()), "starting")
      assert.equal(yield* reasonOf(running.start(installation(), manifest(), ports)), "already-running")
      gate.release()
      yield* Fiber.join(first)
      assert.equal(running.status(key()), "running")
    }),
  )
})

test("stop during start stops the build", async () => {
  const gate = barrier()
  const seen = world({ building: () => gate.block })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(reasonOf(running.start(installation(), manifest(), ports)))
      yield* gate.entered
      const stopped = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
      assert.equal(running.status(key()), "stopping")
      assert.equal(yield* reasonOf(running.start(installation(), manifest(), ports)), "stopping")
      assert.deepEqual(yield* Fiber.join(stopped), clean)
      assert.equal(yield* Fiber.join(first), "stopped")
      assert.equal(running.status(key()), "stopped")
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("stop between the end of the build and the continuation of start creates no runtime", async () => {
  const gate = barrier()
  let stopped: Promise<unknown> | undefined
  let stopNow: (() => void) | undefined
  const seen = world({
    // The last step of the build: stop arrives before `start` is resumed.
    building: () => gate.block.pipe(Effect.ensuring(Effect.sync(() => queueMicrotask(() => stopNow?.())))),
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      stopNow = () => {
        stopped = Effect.runPromise(running.stop(key()))
      }
      const first = yield* Effect.forkChild(reasonOf(running.start(installation(), manifest(), ports)))
      yield* gate.entered
      gate.release()
      assert.equal(yield* Fiber.join(first), "stopped")
      assert.deepEqual(yield* Effect.promise(async () => await stopped), clean)
      assert.equal(running.status(key()), "stopped")
      assert.equal((yield* Effect.flip(running.invoke(key(), "c", {}, cause))).code, "unavailable")
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("an interrupted start stops the plugin and a new start succeeds", async () => {
  let gate = barrier()
  const seen = world({ building: () => gate.block })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(running.start(installation(), manifest(), ports))
      yield* gate.entered
      yield* Fiber.interrupt(first)
      assert.equal(running.status(key()), "stopped")
      assert.deepEqual([seen.acquired, seen.released], [1, 1])
      gate = barrier()
      gate.release()
      yield* running.start(installation(), manifest(), ports)
      assert.equal(running.status(key()), "running")
    }),
  )
})

test("closing the module stops a starting plugin and refuses new ones", async () => {
  const gate = barrier()
  const seen = world({ building: () => gate.block })
  await scenario(seen, ({ running, close }) =>
    Effect.gen(function* () {
      const first = yield* Effect.forkChild(reasonOf(running.start(installation(), manifest(), ports)))
      yield* gate.entered
      yield* close
      assert.equal(yield* Fiber.join(first), "stopped")
      assert.equal(running.status(key()), "stopped")
      const late = yield* Effect.flip(running.start(installation(), manifest(), ports))
      assert.ok(failed("stopped")(late))
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

const unreleasable = () => Effect.addFinalizer(() => Effect.die(new Error("cannot release")))
const causesOf = (debts: readonly unknown[]) => debts.map((debt) => String(Reflect.get(Object(debt), "cause")))

test("cleanup debts reach the answer of stop", async () => {
  await scenario(world({ building: unreleasable }), ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      const report = yield* running.stop(key())
      assert.equal(report.complete, false)
      assert.deepEqual(causesOf(report.debts), ["Error: cannot release"])
    }),
  )
})

test("cleanup debts of a failed build reach the answer of start", async () => {
  const boom = new StartFailed({ reason: "failed", cause: "boom" })
  const seen = world({ building: () => unreleasable().pipe(Effect.andThen(Effect.fail(boom))) })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(running.start(installation(), manifest(), ports))
      assert.equal(Reflect.get(Object(error.cause), "error"), "boom")
      assert.deepEqual(causesOf(Reflect.get(Object(error.cause), "debts")), ["Error: cannot release"])
    }),
  )
})
