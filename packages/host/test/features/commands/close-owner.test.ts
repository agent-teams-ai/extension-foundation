import assert from "node:assert/strict"
import test from "node:test"
import { Cause, Deferred, Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { closeCommandsIn } from "../../../src/features/commands/composition/close-commands.ts"

const complete = { complete: true, settled: true, debts: [] } as const

for (const explicit of [false, true]) {
  test(`the native owner finalizer closes successfully with explicit close ${explicit}`, async () => {
    let calls = 0
    const { close, finalize } = closeCommandsIn(() => Effect.sync(() => { calls += 1; return complete }))
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      yield* Effect.addFinalizer(() => finalize.pipe(Effect.asVoid))
      if (explicit) assert.deepEqual(yield* close, complete)
    })))
    assert.equal(calls, 1, "finalization observes the original completed task, without re-running cleanup")
  })
}

test("cancelling and timing out close observers retain the same actual cleanup", async () => {
  let calls = 0
  let settled = false
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const { close } = closeCommandsIn(() => Effect.gen(function* () {
      calls += 1
      yield* Deferred.succeed(entered, undefined)
      yield* Deferred.await(release)
      settled = true
      return complete
    }))
    const canceled = yield* Effect.forkChild(close)
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(canceled)
    assert.equal(settled, false)
    const timed = yield* Effect.forkChild(close)
    yield* TestClock.adjust(1_000)
    assert.deepEqual(yield* Fiber.join(timed), {
      complete: false, settled: false, debts: [{ kind: "commands-cleanup-pending" }],
    })
    assert.equal(calls, 1)
    assert.equal(settled, false)
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual(yield* close, complete)
    assert.deepEqual(yield* close, complete)
    assert.equal(settled, true)
    assert.equal(calls, 1)
  })).pipe(Effect.provide(TestClock.layer())))
})

test("a terminal close failure is retained and never becomes a successful retry", async () => {
  const failure = new Error("actual cleanup failed")
  let calls = 0
  const { close } = closeCommandsIn(() => Effect.suspend(() => { calls += 1; return Effect.die(failure) }))
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const exit = await Effect.runPromise(Effect.exit(close))
    assert.ok(Exit.isFailure(exit))
    assert.equal(Cause.squash(exit.cause), failure)
  }
  assert.equal(calls, 1)
})

test("an incomplete snapshot permits re-observation after actual cleanup progresses", async () => {
  let calls = 0
  const { close } = closeCommandsIn(() => Effect.sync(() => {
    calls += 1
    return calls === 1 ? { complete: false, settled: false, debts: [{ kind: "still-owned" }] } : complete
  }))
  assert.equal((await Effect.runPromise(close)).settled, false)
  assert.deepEqual(await Effect.runPromise(close), complete)
  assert.deepEqual(await Effect.runPromise(close), complete)
  assert.equal(calls, 2)
})

test("settled cleanup debt remains the original terminal result for every observer", async () => {
  let calls = 0
  const debt = { complete: false, settled: true, debts: [{ kind: "terminal-cleanup-failed" }] } as const
  const owner = closeCommandsIn(() => Effect.sync(() => { calls += 1; return debt }))
  assert.deepEqual(await Effect.runPromise(owner.close), debt)
  assert.deepEqual(await Effect.runPromise(owner.close), debt)
  assert.deepEqual(await Effect.runPromise(owner.finalize), debt)
  assert.equal(calls, 1)
})

test("native finalization awaits the same delayed task beyond the public observer deadline", async () => {
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let live = false
  let calls = 0
  let disposed = 0
  const owner = closeCommandsIn(() => Effect.gen(function* () {
    calls += 1
    entered.resolve()
    yield* Effect.promise(() => release.promise)
    assert.equal(live, true, "actual cleanup still holds the acquired resource")
    return complete
  }))
  const scope = Effect.scoped(Effect.gen(function* () {
    yield* Effect.acquireRelease(Effect.sync(() => { live = true }), () => Effect.sync(() => {
      live = false
      disposed += 1
    }))
    yield* Effect.addFinalizer(() => owner.finalize)
  }))
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const closing = yield* Effect.forkChild(scope)
    yield* Effect.promise(() => entered.promise)
    yield* TestClock.adjust(2_000)
    assert.equal(live, true)
    assert.equal(disposed, 0)
    assert.equal(calls, 1)
    release.resolve()
    yield* Fiber.join(closing)
    assert.equal(live, false)
    assert.equal(disposed, 1)
  })).pipe(Effect.ensuring(Effect.sync(() => release.resolve())), Effect.provide(TestClock.layer())))
})

test("cached terminal cleanup facts cannot be mutated by their writer or an observer", async () => {
  let calls = 0
  const original = { complete: false, settled: true, debts: [{ kind: "cleanup-debt", identity: { root: "held" } }] }
  const expected = structuredClone(original)
  const owner = closeCommandsIn(() => Effect.sync(() => { calls += 1; return original }))
  const first = await Effect.runPromise(owner.close)
  assert.notEqual(first, original)
  assert.notEqual(first.debts, original.debts)
  assert.notEqual(first.debts[0], original.debts[0])
  original.complete = true
  original.settled = false
  original.debts[0]!.identity.root = "forged"
  assert.throws(() => Object.assign(first, { complete: true, settled: false }), TypeError)
  assert.throws(() => Object.assign(first.debts, { length: 0 }), TypeError)
  const debt = first.debts[0]
  assert.ok(typeof debt === "object" && debt !== null && "identity" in debt)
  const identity = debt.identity
  assert.ok(typeof identity === "object" && identity !== null)
  assert.throws(() => Object.assign(identity, { root: "forged" }), TypeError)
  assert.deepEqual(await Effect.runPromise(owner.close), expected)
  assert.deepEqual(await Effect.runPromise(owner.finalize), expected)
  assert.equal(calls, 1)
})


test("opaque debt values and accessors produce bounded inert facts without exposing their contents", async () => {
  let reads = 0
  const coded = Object.defineProperty({ kind: "cleanup-failed", code: "shutdown-denied" }, "cause", {
    enumerable: true, get: () => { reads += 1; throw new Error("private getter") },
  })
  Object.defineProperty(coded, "phase", { enumerable: true, get: () => { reads += 1; return "private phase" } })
  Object.defineProperty(coded, "identity", { enumerable: true, get: () => { reads += 1; return { root: "private root" } } })
  const map = new Map([["secret", "private map value"]])
  const set = new Set(["private set value"])
  const owner = closeCommandsIn(() => Effect.succeed({ complete: false, settled: true,
    debts: [coded, map, set, ...Array.from({ length: 70 }, () => ({ kind: "cleanup-failed" }))],
  }))
  const report = await Effect.runPromise(owner.close)
  assert.equal(report.complete, false)
  assert.equal(report.settled, true)
  assert.deepEqual(report.debts.slice(0, 3), [
    { kind: "cleanup-failed", code: "shutdown-denied" }, { kind: "cleanup-debt" }, { kind: "cleanup-debt" },
  ])
  assert.equal(report.debts.length, 65)
  assert.deepEqual(report.debts.at(-1), { kind: "additional-cleanup-pending", count: 9 })
  assert.equal(reads, 0)
  map.set("secret", "changed")
  set.add("changed")
  assert.equal(JSON.stringify(report).includes("private"), false)
  assert.equal(await Effect.runPromise(owner.finalize), report)
})
