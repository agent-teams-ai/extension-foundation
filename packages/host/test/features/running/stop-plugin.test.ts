import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import { barrier, cause, installation, key, manifest, ports, scenario, world } from "./support.ts"
import type { Behaviour } from "./support.ts"

const clean = { complete: true, settled: true, debts: [] }
const codeOf = (effect: Effect.Effect<unknown, CallFailed>) =>
  effect.pipe(
    Effect.as("returned"),
    Effect.catch((error) => Effect.succeed(error.code)),
  )
/** Waits at `gate` until the signal of its call fires. */
const listening = (gate: ReturnType<typeof barrier>, fired: string[]): Behaviour => (contribution, _i, _c, signal) => {
  signal.addEventListener("abort", () => {
    fired.push(contribution)
    gate.release()
  })
  return gate.wait()
}

test("stop cancels a call in flight and reports no debt", async () => {
  const gate = barrier()
  const fired: string[] = []
  const seen = world({ behaviour: listening(gate, fired) })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      const call = yield* Effect.forkChild(codeOf(running.invoke(key(), "c", {}, cause)))
      yield* gate.entered
      assert.deepEqual(yield* running.stop(key()), clean)
      assert.equal(yield* Fiber.join(call), "cancelled")
      assert.deepEqual(fired, ["c"])
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("a call that ignores the signal is left after 5 seconds and reported once", async () => {
  const gate = barrier()
  let calls = 0
  const seen = world({
    behaviour: () => {
      calls += 1
      return gate.wait()
    },
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      const call = yield* Effect.forkChild(codeOf(running.invoke(key(), "slow", {}, cause)))
      yield* gate.entered
      const first = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
      const second = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
      // New calls are already refused while the plugin is stopping.
      assert.equal(yield* codeOf(running.invoke(key(), "late", {}, cause)), "unavailable")
      assert.equal(running.status(key()), "stopping")
      yield* TestClock.adjust("4999 millis")
      assert.equal(running.status(key()), "stopping")
      yield* TestClock.adjust("1 millis")
      const report = yield* Fiber.join(first)
      assert.deepEqual(report, { complete: false, settled: true, debts: [{ kind: "call-still-running", contribution: "slow" }] })
      assert.equal(yield* Fiber.join(second), report)
      assert.equal(yield* Fiber.join(call), "cancelled")
      assert.equal(calls, 1)
      assert.equal(running.status(key()), "stopped")
      assert.deepEqual(yield* running.stop(key()), clean)
      gate.release()
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [1, 1])
})

test("stopping one plugin does not touch the call of another", async () => {
  const gate = barrier()
  let fired = false
  const seen = world({
    behaviour: async (_c, _i, _why, signal) => {
      signal.addEventListener("abort", () => {
        fired = true
      })
      await gate.wait()
      return "done"
    },
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      yield* running.start(installation("bob/history"), manifest(), ports)
      const call = yield* Effect.forkChild(running.invoke(key(), "c", {}, cause))
      yield* gate.entered
      yield* running.stop(key("bob/history"))
      assert.equal(fired, false)
      gate.release()
      assert.equal(yield* Fiber.join(call), "done")
    }),
  )
})

test("a plugin calls its own operation through the Host", async () => {
  const seen = world({
    behaviour: async (contribution, _i, why, _s, given) =>
      contribution === "outer"
        ? await Effect.runPromise(given.call({ plugin: "acme/projects", version: "1.0.0", contribution: "outer" }, "inner", null, why))
        : "inner answered",
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), {
        ...ports,
        call: (_caller, target, input, why) => running.invoke(key(), target, { input }, why).pipe(Effect.map((output) => String(output))),
      })
      assert.equal(yield* running.invoke(key(), "outer", {}, cause), "inner answered")
    }),
  )
})

test("interrupting one of two calls fires only its signal", async () => {
  const gate = barrier()
  const fired: string[] = []
  const entered: string[] = []
  const seen = world({
    behaviour: (contribution, _i, _why, signal) => {
      entered.push(contribution)
      signal.addEventListener("abort", () => fired.push(contribution))
      return gate.wait().then(() => contribution)
    },
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      const one = yield* Effect.forkChild(running.invoke(key(), "one", {}, cause), { startImmediately: true })
      const two = yield* Effect.forkChild(running.invoke(key(), "two", {}, cause), { startImmediately: true })
      yield* gate.entered
      yield* Fiber.interrupt(one)
      assert.deepEqual(fired, ["one"])
      gate.release()
      assert.equal(yield* Fiber.join(two), "two")
      assert.deepEqual(fired, ["one"])
      assert.deepEqual(yield* running.stop(key()), clean)
    }),
  )
  assert.deepEqual(entered, ["one", "two"])
})

test("the 1001st call is limited without reaching the plugin", async () => {
  const gate = barrier()
  let calls = 0
  const seen = world({
    behaviour: async () => {
      calls += 1
      await gate.wait()
      return "done"
    },
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation(), manifest(), ports)
      const fibers = []
      for (let index = 0; index < 1000; index += 1) {
        fibers.push(yield* Effect.forkChild(running.invoke(key(), "c", {}, cause), { startImmediately: true }))
      }
      assert.equal(calls, 1000)
      assert.equal(yield* codeOf(running.invoke(key(), "c", {}, cause)), "limited")
      assert.equal(calls, 1000)
      gate.release()
      yield* Fiber.joinAll(fibers)
      assert.equal(yield* running.invoke(key(), "c", {}, cause), "done")
    }),
  )
})

test("a failure of the plugin code keeps its code; anything else is failed", async () => {
  const seen = world({
    behaviour: async (contribution) => {
      throw contribution === "coded" ? new CallFailed({ code: "denied", retry: "never" }) : new Error("secret")
    },
  })
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      assert.equal(yield* codeOf(running.invoke(key(), "coded", {}, cause)), "unavailable")
      yield* running.start(installation(), manifest(), ports)
      assert.equal(yield* codeOf(running.invoke(key(), "coded", {}, cause)), "denied")
      const other = yield* Effect.flip(running.invoke(key(), "plain", {}, cause))
      assert.deepEqual([other.code, other.retry, other.detail], ["failed", "never", undefined])
    }),
  )
})

test("a call left behind is a debt only until its code ends", async () => {
  for (const ends of [true, false]) {
    const gate = barrier()
    const seen = world({ behaviour: () => gate.wait() })
    await scenario(seen, ({ running }) =>
      Effect.gen(function* () {
        yield* running.start(installation(), manifest(), ports)
        const call = yield* Effect.forkChild(running.invoke(key(), "c", {}, cause))
        yield* gate.entered
        yield* Fiber.interrupt(call)
        yield* TestClock.adjust("5 seconds")
        if (ends) {
          gate.release()
          yield* Effect.promise(() => new Promise(setImmediate))
        }
        const report = yield* running.stop(key())
        assert.equal(report.debts.length, ends ? 0 : 1)
        gate.release()
      }),
    )
  }
})

test("the same plugin in two areas is two plugins", async () => {
  const seen = world()
  await scenario(seen, ({ running }) =>
    Effect.gen(function* () {
      yield* running.start(installation("acme/projects", "w1"), manifest(), ports)
      yield* running.start(installation("acme/projects", "w2"), manifest(), ports)
      yield* running.stop(key("acme/projects", "w1"))
      assert.equal(running.status(key("acme/projects", "w1")), "stopped")
      assert.equal(running.status(key("acme/projects", "w2")), "running")
      assert.equal(yield* running.invoke(key("acme/projects", "w2"), "c", { input: 2 }, cause), 2)
    }),
  )
  assert.deepEqual([seen.acquired, seen.released], [2, 2])
})

/** Enough steps before the operation to make the scheduler yield somewhere inside it. */
const after = <A, E>(steps: number, effect: Effect.Effect<A, E>): Effect.Effect<A, E> => {
  let before: Effect.Effect<void> = Effect.void
  for (let step = 0; step < steps; step += 1) {
    before = Effect.andThen(before, Effect.void)
  }
  return Effect.andThen(before, effect)
}

test("an interrupt at any scheduler yield leaves no plugin starting and no call without its signal", async () => {
  // The whole yield budget of the scheduler: the step that lands inside an operation is not known in advance.
  for (let steps = 0; steps < 2100; steps += 1) {
    let started = 0
    let fired = 0
    const gate = barrier()
    const seen = world({
      behaviour: (_c, _i, _w, signal) => {
        started += 1
        signal.addEventListener("abort", () => {
          fired += 1
          gate.release()
        })
        return gate.wait()
      },
    })
    await scenario(seen, ({ running }) =>
      Effect.gen(function* () {
        const start = yield* Effect.forkChild(after(steps, running.start(installation(), manifest(), ports)), {
          startImmediately: true,
        })
        yield* Fiber.interrupt(start)
        assert.equal(running.status(key()), "stopped", `start, ${steps} steps`)
        yield* running.start(installation(), manifest(), ports)
        const call = yield* Effect.forkChild(after(steps, running.invoke(key(), "c", {}, cause)), {
          startImmediately: true,
        })
        yield* Fiber.interrupt(call)
        yield* Effect.promise(() => new Promise(setImmediate))
        assert.equal(fired, started, `invoke, ${steps} steps`)
      }),
    )
  }
})
