import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import { barrier, cause, lifetime, installation, key, manifest, ports, scenario, world } from "./support.ts"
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
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      const call = yield* Effect.forkChild(codeOf(running.invoke(key(), "c", {}, { cause, admitted: () => true, lifetime })))
      yield* gate.entered
      assert.deepEqual(yield* running.stop(key()), clean)
      assert.equal(yield* Fiber.join(call), "cancelled")
      assert.deepEqual(fired, ["c"])
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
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
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      const call = yield* Effect.forkChild(codeOf(running.invoke(key(), "slow", {}, { cause, admitted: () => true, lifetime })))
      yield* gate.entered
      const first = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
      const second = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
      // New calls are already refused while the plugin is stopping.
      assert.equal(yield* codeOf(running.invoke(key(), "late", {}, { cause, admitted: () => true, lifetime })), "unavailable")
      assert.equal(running.status(key()), "stopping")
      yield* TestClock.adjust("4999 millis")
      assert.equal(running.status(key()), "stopping")
      yield* TestClock.adjust("1 millis")
      const report = yield* Fiber.join(first)
      assert.equal(report.complete, false)
      assert.equal(report.settled, false)
      assert.ok(report.debts.length >= 1)
      assert.equal(seen.released, 0)
      assert.equal(yield* Fiber.join(second), report)
      assert.equal(yield* Fiber.join(call), "cancelled")
      assert.equal(calls, 1)
      assert.equal(running.status(key()), "stopping")
      assert.equal(yield* running.stop(key()), report)
      gate.release()
      yield* Effect.promise(() => new Promise(setImmediate))
      assert.equal(running.status(key()), "stopped")
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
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
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const siblingManifest = { ...manifest(), id: "bob/history" }
      const sibling = yield* installations.create(installation("bob/history"), siblingManifest)
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      yield* running.start(sibling, siblingManifest, ports)
      const call = yield* Effect.forkChild(running.invoke(key(), "c", {}, { cause, admitted: () => true, lifetime }))
      yield* gate.entered
      yield* running.stop(key("bob/history"))
      assert.equal(fired, false)
      gate.release()
      assert.equal(yield* Fiber.join(call), "done")
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
  )
})

test("a plugin calls its own operation through the Host", async () => {
  let actualInstallationId = ""
  const seen = world({
    behaviour: async (contribution, invocation, why, _s, given) =>
      contribution === "outer"
        ? await Effect.runPromise(given.call({ plugin: "acme/projects", version: "1.0.0", contribution: "outer" }, "inner", null,
          { cause: why, lifetime: invocation.lifetime, installationId: actualInstallationId }))
        : "inner answered",
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      actualInstallationId = initial.installationId
      yield* running.start(initial, manifest(), {
        ...ports,
        call: (_caller, target, input, scope) => running.invoke(key(), target, { input },
          { cause: scope.cause, admitted: () => true, lifetime: scope.lifetime }).pipe(Effect.map((output) => String(output))),
      })
      assert.equal(yield* running.invoke(key(), "outer", {}, { cause, admitted: () => true, lifetime }), "inner answered")
    }),
  )
})

test("interrupting one of two calls fires only its signal", async () => {
  const gate = barrier()
  const fired: string[] = []
  const entered: string[] = []
  const bothEntered = Promise.withResolvers<void>()
  const seen = world({
    behaviour: (contribution, _i, _why, signal) => {
      entered.push(contribution)
      const interrupted = () => { fired.push(contribution) }
      signal.addEventListener("abort", interrupted)
      if (entered.length === 2) bothEntered.resolve()
      return gate.wait().then(() => contribution).finally(() => { signal.removeEventListener("abort", interrupted) })
    },
  })
  await scenario(seen, ({ running, installations, lifetimes }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      const firstCause = { ...cause, root: "root:one", activity: "activity:one" }
      const secondCause = { ...cause, root: "root:two", activity: "activity:two" }
      const firstRoot = yield* lifetimes.open(key().area, firstCause.root)
      const secondRoot = yield* lifetimes.open(key().area, secondCause.root)
      const one = yield* Effect.forkChild(running.invoke(key(), "one", {}, { cause: firstCause, admitted: () => true, lifetime: firstRoot }).pipe(
        Effect.ensuring(Effect.sync(firstRoot.release))), { startImmediately: true })
      const two = yield* Effect.forkChild(running.invoke(key(), "two", {}, { cause: secondCause, admitted: () => true, lifetime: secondRoot }).pipe(
        Effect.ensuring(Effect.sync(secondRoot.release))), { startImmediately: true })
      yield* Effect.promise(() => bothEntered.promise)
      yield* Fiber.interrupt(one)
      assert.deepEqual(fired, ["one"])
      gate.release()
      assert.equal(yield* Fiber.join(two), "two")
      assert.deepEqual(fired, ["one"])
      assert.deepEqual(yield* running.stop(key()), clean)
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
  )
  assert.deepEqual(entered, ["one", "two"])
})

test("the 1001st call is limited without reaching the plugin", async () => {
  const gate = barrier()
  let calls = 0
  const allEntered = Promise.withResolvers<void>()
  const seen = world({
    behaviour: async () => {
      calls += 1
      if (calls === 1000) allEntered.resolve()
      await gate.wait()
      return "done"
    },
  })
  await scenario(seen, ({ running, installations, lifetimes }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      yield* running.start(initial, manifest(), ports)
      const fibers = []
      for (let index = 0; index < 1000; index += 1) {
        const caller = { ...cause, root: `root:${index}`, activity: `activity:${index}` }
        const borrowed = yield* lifetimes.open(key().area, caller.root)
        fibers.push(yield* Effect.forkChild(running.invoke(key(), "c", {}, { cause: caller, admitted: () => true, lifetime: borrowed }).pipe(
          Effect.ensuring(Effect.sync(borrowed.release))), { startImmediately: true }))
      }
      yield* Effect.promise(() => allEntered.promise)
      assert.equal(calls, 1000)
      const overflow = yield* lifetimes.open(key().area, "root:overflow")
      assert.equal(yield* codeOf(running.invoke(key(), "c", {}, { cause: { ...cause, root: "root:overflow" }, admitted: () => true, lifetime: overflow })).pipe(
        Effect.ensuring(Effect.sync(overflow.release))), "limited")
      assert.equal(calls, 1000)
      gate.release()
      yield* Fiber.joinAll(fibers)
      const after = yield* lifetimes.open(key().area, "root:after")
      assert.equal(yield* running.invoke(key(), "c", {}, { cause: { ...cause, root: "root:after" }, admitted: () => true, lifetime: after }).pipe(
        Effect.ensuring(Effect.sync(after.release))), "done")
      assert.equal(lifetimes.snapshot().complete, true)
    }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
  )
})

test("a failure of the plugin code keeps its code; anything else is failed", async () => {
  const seen = world({
    behaviour: async (contribution) => {
      throw contribution === "coded" ? new CallFailed({ code: "denied", retry: "never" }) : new Error("secret")
    },
  })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
      assert.equal(yield* codeOf(running.invoke(key(), "coded", {}, { cause, admitted: () => true, lifetime })), "unavailable")
      yield* running.start(initial, manifest(), ports)
      assert.equal(yield* codeOf(running.invoke(key(), "coded", {}, { cause, admitted: () => true, lifetime })), "denied")
      const other = yield* Effect.flip(running.invoke(key(), "plain", {}, { cause, admitted: () => true, lifetime }))
      assert.deepEqual([other.code, other.retry, other.detail], ["failed", "never", undefined])
    }),
  )
})

test("a call left behind is a debt only until its code ends", async () => {
  for (const ends of [true, false]) {
    const gate = barrier()
    const seen = world({ behaviour: () => gate.wait() })
    await scenario(seen, ({ running, installations }) =>
      Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
        yield* running.start(initial, manifest(), ports)
        const call = yield* Effect.forkChild(running.invoke(key(), "c", {}, { cause, admitted: () => true, lifetime }))
        yield* gate.entered
        yield* Fiber.interrupt(call)
        yield* TestClock.adjust("5 seconds")
        if (ends) {
          gate.release()
          yield* Effect.promise(() => new Promise(setImmediate))
        }
        const stopping = yield* Effect.forkChild(running.stop(key()), { startImmediately: true })
        if (!ends) yield* TestClock.adjust("5 seconds")
        const report = yield* Fiber.join(stopping)
        assert.equal(report.complete, ends)
        assert.equal(report.settled, ends)
        gate.release()
      }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
    )
  }
})

test("the same plugin in two areas is two plugins", async () => {
  const seen = world()
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const firstArea = yield* installations.create(installation("acme/projects", "w1"), manifest())
      const secondArea = yield* installations.create(installation("acme/projects", "w2"), manifest())
      yield* running.start(firstArea, manifest(), ports)
      yield* running.start(secondArea, manifest(), ports)
      yield* running.stop(key("acme/projects", "w1"))
      assert.equal(running.status(key("acme/projects", "w1")), "stopped")
      assert.equal(running.status(key("acme/projects", "w2")), "running")
      assert.equal(yield* running.invoke(key("acme/projects", "w2"), "c", { input: 2 }, { cause, admitted: () => true, lifetime }), 2)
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
    await scenario(seen, ({ running, installations }) =>
      Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest())
        const start = yield* Effect.forkChild(after(steps, running.start(initial, manifest(), ports)), {
          startImmediately: true,
        })
        yield* Fiber.interrupt(start)
        assert.equal(running.status(key()), "stopped", `start, ${steps} steps`)
        yield* running.start(initial, manifest(), ports)
        const call = yield* Effect.forkChild(after(steps, running.invoke(key(), "c", {}, { cause, admitted: () => true, lifetime })), {
          startImmediately: true,
        })
        yield* Fiber.interrupt(call)
        yield* Effect.promise(() => new Promise(setImmediate))
        assert.equal(fired, started, `invoke, ${steps} steps`)
      }).pipe(Effect.ensuring(Effect.sync(() => { gate.release() }))),
    )
  }
})
