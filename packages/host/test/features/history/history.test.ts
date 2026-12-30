import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { HistoryLine } from "../../../src/features/history/contracts/history.ts"
import { historyChecks } from "../../../src/features/history/testing/history-checks.ts"
import { createMemoryHistory } from "../../../src/features/history/testing/memory-history.ts"
import { started, withHistory, world } from "./support.ts"

for (const check of historyChecks(async () => ({ history: createMemoryHistory(), dispose: async () => {} }))) {
  test(`memory history: ${check.name}`, check.run)
}

const filter = { area: "team" }
const done = { code: "done", objects: [] }

test("a start that cannot be stored fails and opens nothing", async () => {
  for (const fault of ["fails", "hangs"] as const) {
    const given = world()
    given.seen.fault = () => fault
    const tag = await withHistory(given, (history) =>
      Effect.gen(function* () {
        const starting = yield* Effect.forkChild(Effect.flip(history.start(started("a1"))))
        yield* TestClock.adjust("5 seconds")
        const failure = yield* Fiber.join(starting)
        given.seen.fault = () => "none"
        yield* history.finish("a1", done)
        return failure._tag
      }))
    assert.equal(tag, "StorageFailed", fault)
    assert.deepEqual(given.seen.lines, [], fault)
  }
})

test("a start whose caller is interrupted while the store hangs opens nothing", async () => {
  const given = world()
  given.seen.fault = () => "hangs"
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      // As in the acquire step of a caller, which cannot be interrupted.
      const starting = yield* Effect.forkChild(Effect.uninterruptible(history.start(started("a1"))), {
        startImmediately: true,
      })
      yield* Fiber.interrupt(starting)
    }))
  assert.deepEqual(given.seen.lines, [])
})

test("a finish of an interrupted caller is stored", async () => {
  const given = world()
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.start(started("a1"))
      const work = yield* Effect.forkChild(
        Effect.never.pipe(Effect.onInterrupt(() => history.finish("a1", { code: "cancelled" }))),
        { startImmediately: true },
      )
      yield* Fiber.interrupt(work)
    }))
  assert.deepEqual(given.seen.lines.map((line) => line.kind), ["started", "finished"])
})

test("a finish that cannot be stored is unknown until a retry stores it", async () => {
  const given = world()
  let failures = 3
  given.seen.fault = (line) => (line.kind === "finished" && failures-- > 0 ? "fails" : "none")
  const results = await withHistory(given, (history) =>
    Effect.gen(function* () {
      const read = Effect.map(history.activities(filter, 10), (list) => list.activities.map((activity) => activity.result))
      yield* history.start(started("a1"))
      const running = yield* read
      yield* history.finish("a1", done)
      const before = yield* read
      // The retries come after 1 and then 2 more seconds.
      yield* TestClock.adjust("2 seconds")
      const between = yield* read
      yield* TestClock.adjust("5 seconds")
      return { running, before, between, after: yield* read }
    }))
  assert.deepEqual(results, { running: ["running"], before: ["unknown"], between: ["unknown"], after: ["done"] })
})

test("only the newest 1,000 waiting lines are kept", async () => {
  const given = world()
  let down = true
  given.seen.fault = (line) => (down && line.kind === "finished" ? "fails" : "none")
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      for (let index = 0; index < 1_001; index += 1) {
        yield* history.start(started(`a${index}`))
        yield* history.finish(`a${index}`, done)
      }
      down = false
    }))
  const finished = given.seen.lines.filter((line) => line.kind === "finished")
  assert.equal(finished.length, 1_000)
  assert.ok(!finished.some((line) => "activity" in line && line.activity === "a0"))
  assert.deepEqual(given.seen.entries.map(({ code, activity }) => ({ code, activity })), [
    { code: "history-lost", activity: "a0" },
  ])
})

test("an answer written again is one decision line, a repeated command is not", async () => {
  const given = world()
  const decision = (what: string) =>
    ({ area: "team", plugin: "acme/a", by: { kind: "person" as const, id: "ann" }, what, objects: [] })
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.decided(decision("always q1#2"))
      yield* TestClock.adjust("1 minute")
      yield* history.decided(decision("always q1#2"))
      yield* history.decided(decision("enable"))
      yield* history.decided(decision("enable"))
    }))
  const stored = new Map(given.seen.lines.map((line) => [line.id, line.kind === "decision" ? line.what : ""]))
  assert.deepEqual([...stored.values()], ["always q1#2", "enable", "enable"])
})

test("an activity without an end, seen by a new module, is unknown", async () => {
  const kept = createMemoryHistory()
  await withHistory(world(kept), (history) => history.start(started("a1")))
  const list = await withHistory(world(kept), (history) => history.activities(filter, 10))
  assert.deepEqual(list.activities.map((activity) => activity.result), ["unknown"])
})

test("a finished capability is a step of its activity and of the open outer one", async () => {
  const card = { type: "app/card", id: ["c1"] }
  const given = world()
  const answers = await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.start(started("op", { target: "acme/a/add" }))
      yield* history.start(started("one", { outer: "op" }))
      yield* history.start(started("two", { outer: "op" }))
      yield* history.start(started("three", { outer: "op" }))
      const one = yield* history.finish("one", { code: "done", objects: [card] })
      // A failed capability and an operation or background run, which names no objects, are no steps.
      yield* history.finish("two", { code: "denied", objects: [card] })
      yield* history.finish("three", { code: "done" })
      return { one: one.done, op: (yield* history.finish("op", { code: "an application text" })).done }
    }))
  const step = { target: "app/cards.add", objects: [card] }
  assert.deepEqual(answers, { one: [step], op: [step] })
  const last = given.seen.lines.at(-1)
  assert.equal(last?.kind === "finished" ? last.result : undefined, "failed")
})

test("the limits are applied at the first use of an area and then every hour", async () => {
  const given = world()
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.start(started("a1"))
      yield* history.start(started("a2"))
      yield* TestClock.adjust("59 minutes")
      assert.equal(given.seen.pruned.length, 2)
      given.seen.listFails = true
      yield* TestClock.adjust("1 minute")
      given.seen.listFails = false
      yield* TestClock.adjust("1 hour")
    }))
  const installed = ["acme/a", "bob/broken"]
  const day = 86_400_000
  assert.deepEqual(given.seen.pruned.slice(0, 2), [
    { area: "team", decisions: false, before: -30 * day, keep: 10_000, installed },
    { area: "team", decisions: true, before: -365 * day, keep: 5_000, installed },
  ])
  assert.equal(given.seen.pruned.length, 4)
  assert.deepEqual(given.seen.entries.map((entry) => entry.code), ["history-prune-failed"])
})

test("a prune that does not answer is reported after 5 s and tried again the next hour", async () => {
  const given = world()
  given.seen.pruneHangs = true
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.start(started("a1"))
      yield* TestClock.adjust("5 seconds")
      assert.deepEqual(given.seen.entries.map((entry) => entry.code), ["history-prune-failed"])
      given.seen.pruneHangs = false
      yield* TestClock.adjust("1 hour")
    }))
  assert.equal(given.seen.pruned.length, 3)
})

test("20,000 activities of one plugin leave 10,000 and the decision that allowed it", async () => {
  const kept = createMemoryHistory()
  const by = { kind: "person", id: "ann" } as const
  await kept.append({ kind: "decision", id: "d", area: "team", at: 0, plugin: "acme/a", by, what: "allow", objects: [] })
  const line = (index: number): HistoryLine =>
    ({ kind: "started", id: `l${index}`, at: index, ...started(`a${index}`) })
  for (let index = 0; index < 20_000; index += 1) {
    await kept.append(line(index))
  }
  await withHistory(world(kept), (history) =>
    Effect.gen(function* () {
      yield* history.activities(filter, 1)
      yield* TestClock.adjust("1 second")
    }))
  const left = await kept.query(filter, 30_000)
  assert.equal(left.filter((entry) => entry.kind === "started").length, 10_000)
  assert.ok(left.some((entry) => entry.kind === "decision"))
})
