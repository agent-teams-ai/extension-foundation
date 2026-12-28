import assert from "node:assert/strict"
import test from "node:test"
import { defineStep } from "@extension-foundation/core"
import { Deferred, Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { data, key, row, state, step, withChanges, world } from "./support.ts"

const first = defineStep<number, number>({ up: (value) => value + 1, down: (value) => value - 1, examples: [0] })
const second = defineStep<number, number>({ up: (value) => value * 2, down: (value) => value / 2, examples: [1] })
const change = () => ({ key, from: data("A", state()), to: data("B", state({ steps: [step("first"), step("second")] })), keep: ["A"] })
const setup = () => {
  const given = world()
  given.store("A", Array.from({ length: 100 }, (_, n) => row(n)))
  given.modules.set("B/steps/first.js", { default: first })
  given.modules.set("B/steps/second.js", { default: second })
  return given
}

test("100 records, three owners: ordered steps, lineage, activity and exact source preservation", async () => {
  const given = setup()
  const original = JSON.stringify(given.records("A"))
  await withChanges(given, (changes) => changes.migrate(change()))
  assert.deepEqual(given.records("B"), Array.from({ length: 100 }, (_, n) => row(n, (n + 1) * 2, { madeFrom: "A" })))
  assert.equal(JSON.stringify(given.records("A")), original)
  assert.deepEqual(given.seen.loads, ["B/steps/first.js", "B/steps/second.js"])
  assert.equal(given.seen.open, 0)
})

test("writes are bounded to eight and migration waits for their real completion", async () => {
  const given = setup()
  await withChanges(given, (changes) => Effect.gen(function* () {
    const eight = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    given.seen.beforeWrite = () => Effect.gen(function* () {
      if (given.seen.active === 8) yield* Deferred.succeed(eight, undefined)
      yield* Deferred.await(release)
    })
    const migrating = yield* Effect.forkChild(changes.migrate(change()), { startImmediately: true })
    yield* Deferred.await(eight)
    assert.equal(given.seen.maximum, 8)
    assert.equal(given.seen.writes, 0)
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(migrating)
  }))
  assert.equal(given.seen.writes, 100)
})

for (const reason of ["file", "error", "bad-value"] as const) test(`record 57 fails safely: ${reason}`, async () => {
  const given = setup()
  given.modules.set("B/steps/second.js", reason === "file" ? { default: {} } : { default: defineStep<number, number>({
    up: (value) => {
      if (value === 58) {
        if (reason === "error") throw new Error("secret record key and private value")
        return Number.NaN
      }
      return value * 2
    }, down: (value) => value / 2, examples: [1],
  }) })
  // NaN serializes to null and fails the final schema, rather than being repaired.
  const original = JSON.stringify(given.records("A"))
  const exit = await withChanges(given, (changes) => Effect.exit(changes.migrate(change())))
  assert.equal(exit._tag, "Failure")
  if (Exit.isFailure(exit)) {
    const rendered = JSON.stringify(exit)
    assert.ok(rendered.includes(reason)); assert.ok(rendered.includes("second"))
    assert.ok(!rendered.includes("secret record key"))
  }
  assert.deepEqual(given.records("B"), [])
  assert.equal(JSON.stringify(given.records("A")), original)
})

test("a rejected Promise is error, a pending step times out through TestClock", async () => {
  const given = setup()
  given.modules.set("B/steps/second.js", { default: defineStep<number, number>({ up: async () => { throw new Error("private") }, down: (n) => n, examples: [0] }) })
  await withChanges(given, (changes) => Effect.gen(function* () {
    const failed = yield* Effect.flip(changes.migrate(change()))
    assert.ok(failed._tag === "MigrationFailed"); assert.equal(failed.reason, "error")
    const entered = yield* Deferred.make<void>()
    given.modules.set("B/steps/second.js", { default: defineStep<number, number>({ up: () => {
      Effect.runSync(Deferred.succeed(entered, undefined))
      return new Promise<number>(() => {})
    }, down: (n) => n, examples: [0] }) })
    const running = yield* Effect.forkChild(Effect.exit(changes.migrate(change())), { startImmediately: true })
    yield* Deferred.await(entered)
    yield* TestClock.adjust("10 seconds")
    const exit = yield* Fiber.join(running)
    assert.ok(Exit.isFailure(exit)); assert.ok(JSON.stringify(exit).includes("timeout"))
  }))
  assert.deepEqual(given.records("B"), [])
})

test("cancellation drains fixture staging; a fresh attempt uses a fresh target", async () => {
  const given = setup()
  await withChanges(given, (changes) => Effect.gen(function* () {
    const waiting = yield* Deferred.make<void>()
    given.seen.beforeWrite = () => Effect.gen(function* () { yield* Deferred.succeed(waiting, undefined); yield* Effect.never })
    const migrating = yield* Effect.forkChild(changes.migrate(change()), { startImmediately: true })
    yield* Deferred.await(waiting)
    yield* Fiber.interrupt(migrating)
    assert.equal(given.seen.open, 0)
    assert.deepEqual(given.records("B"), [])
    given.seen.beforeWrite = () => Effect.void
    // This fake has no publishable pending reservation. A real rejected attempt retains its target;
    // after definitive rejection I7 must allocate a new attempt and target, never reuse B.
    const next = change()
    yield* changes.migrate({ ...next, to: { ...next.to, set: "C" } })
  }))
  assert.equal(given.records("C").length, 100)
})

test("an error while retiring staging cannot replace the transformation failure", async () => {
  const given = setup()
  given.seen.cleanupFails = true
  given.modules.set("B/steps/second.js", { default: defineStep<number, number>({ up: () => { throw new Error("private") }, down: (n) => n, examples: [0] }) })
  const failure = await withChanges(given, (changes) => Effect.flip(changes.migrate(change())))
  assert.ok(failure._tag === "MigrationFailed"); assert.equal(failure.reason, "error")
  assert.deepEqual(failure, { _tag: "MigrationFailed", state: "acme/board/rows", step: "second", reason: "error" })
  assert.equal(Object.getPrototypeOf(failure), Object.prototype)
  assert.ok(Object.isFrozen(failure))
  assert.deepEqual(Object.getOwnPropertySymbols(failure), [])
  assert.ok(given.sets.has("B"))
  assert.equal(given.seen.open, 0)
})

test("input mutation never changes stored values, and class answers are detached JSON", async () => {
  const given = world()
  const schema = { type: "object", properties: { n: { type: "number" } }, required: ["n"] }
  const from = data("A", state({ value: schema, initial: { n: 0 } }))
  const to = data("B", state({ value: schema, initial: { n: 0 }, steps: [step("copy")] }))
  const original = row(1, { n: 1 })
  given.store("A", [original])
  class Answer { readonly n: number; constructor(n: number) { this.n = n } }
  given.modules.set("B/steps/copy.js", { default: defineStep<{ n: number }, { n: number }>({ up: (input, about) => {
    assert.equal(about.key, 1)
    assert.ok(Object.isFrozen(input))
    assert.throws(() => { input.n = 99 }, TypeError)
    return new Answer(input.n + 1)
  }, down: (value) => ({ n: value.n - 1 }), examples: [{ n: 0 }] }) })
  await withChanges(given, (changes) => changes.migrate({ key, from, to, keep: ["A"] }))
  assert.deepEqual(original.value, { n: 1 })
  assert.deepEqual(given.records("B").at(0)?.value, { n: 2 })
  assert.equal(Object.getPrototypeOf(given.records("B").at(0)?.value), Object.prototype)
})

test("no-step copies still validate and mark lineage; aliases write only the new state ID", async () => {
  const given = world()
  const old = state()
  const next = state({ id: "acme/board/renamed", renamedFrom: [old.id] })
  given.store("A", [row(1)])
  await withChanges(given, (changes) => changes.migrate({ key, from: data("A", old), to: data("B", next), keep: ["A"] }))
  assert.deepEqual(given.records("B"), [row(1, 1, { state: next.id, madeFrom: "A" })])
  assert.deepEqual(given.seen.loads, [])
})
