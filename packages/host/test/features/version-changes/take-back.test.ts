import assert from "node:assert/strict"
import test from "node:test"
import { defineStep } from "@extension-foundation/core"
import { Effect } from "effect"
import { data, key, row, state, step, withChanges, world } from "./support.ts"

interface Old { readonly n: number }
interface Rich { readonly n: number; readonly rich: string }
const oldSchema = { type: "object", properties: { n: { type: "number" } }, required: ["n"], additionalProperties: false }
const richSchema = { type: "object", properties: { n: { type: "number" }, rich: { type: "string" } }, required: ["n", "rich"], additionalProperties: false }
const old = state({ value: oldSchema, initial: { n: 0 } })
const rich = state({ value: richSchema, initial: { n: 0, rich: "" }, steps: [step("rich")] })
const conversion = defineStep<Old, Rich>({ up: (value) => ({ ...value, rich: "default" }), down: ({ n }) => ({ n }), examples: [{ n: 0 }] })
const reverse = (from = data("B", rich), to = data("C", old)) => ({ key, from, to, before: "A", keep: ["A", "B"] })
const setup = () => {
  const given = world()
  given.store("A", [row(0, { n: 0 }), row(1, { n: 1 }), row(2, { n: 2 })])
  given.modules.set("B/steps/rich.js", { default: conversion })
  given.modules.set("D/steps/rich.js", { default: conversion })
  return given
}

test("there, back and there: untouched, changed, created and deleted records have distinct lineage", async () => {
  const given = setup()
  await withChanges(given, (changes) => Effect.gen(function* () {
    yield* changes.migrate({ key, from: data("A", old), to: data("B", rich), keep: ["A"] })
    const p = given.records("B").find((row) => row.item === "0")!
    const pRich = { ...p, value: { n: 0, rich: "untouched-rich" } }
    // The extra detail was produced by the newer version, before rollback.
    given.store("B", [pRich, row(1, { n: 11, rich: "edited-rich" }), row(3, { n: 3, rich: "created-rich" })])
    const beforeA = JSON.stringify(given.records("A"))
    const beforeB = JSON.stringify(given.records("B"))
    yield* changes.takeBack(reverse())
    assert.deepEqual(given.records("C"), [row(0, { n: 0 }, { madeFrom: "B" }), row(1, { n: 11 }, { madeFrom: "B" }), row(3, { n: 3 }, { madeFrom: "B" })])
    assert.equal(JSON.stringify(given.records("A")), beforeA)
    assert.equal(JSON.stringify(given.records("B")), beforeB)
    // A new write (including equal bytes) clears madeFrom. A current deletion stays absent.
    given.store("C", [row(1, { n: 12 }), row(3, { n: 3 }, { madeFrom: "B" })])
    yield* changes.migrate({ key, from: data("C", old), to: data("D", rich), later: data("B", rich), keep: ["A", "B", "C"] })
    // Reads have no ordering contract; the later row can finish before the row running an up step.
    assert.deepEqual(given.records("D").toSorted((a, b) => Number(a.item) - Number(b.item)),
      [row(1, { n: 12, rich: "default" }, { madeFrom: "C" }), row(3, { n: 3, rich: "created-rich" }, { madeFrom: "C" })])
    assert.equal(JSON.stringify(given.records("B")), beforeB)
  }))
})

test("an exact earlier snapshot defeats broken down and one-way steps only for untouched records", async () => {
  for (const oneWay of [false, true]) {
    const given = setup()
    const newer = { ...rich, steps: [step("rich", oneWay ? true : undefined)] }
    given.store("B", [row(0, { n: 0, rich: "preserved" }, { madeFrom: "A" })])
    given.modules.set("B/steps/rich.js", { default: defineStep<Old, Rich>({ up: conversion.up,
      down: oneWay ? "not-possible" : () => { throw new Error("must not run") }, examples: [{ n: 0 }] }) })
    await withChanges(given, (changes) => Effect.gen(function* () {
      assert.deepEqual(yield* changes.oneWay({ key, from: data("B", newer), to: data("C", old), before: "A" }), [])
      yield* changes.takeBack(reverse(data("B", newer)))
    }))
    assert.deepEqual(given.records("C"), [row(0, { n: 0 }, { madeFrom: "B" })])
    assert.deepEqual(given.seen.loads, [])
  }
})

test("one-way eligibility preflights every edited row before even reserving staging", async () => {
  const given = setup()
  const newer = { ...rich, steps: [step("rich", true)] }
  given.store("B", [row(0, { n: 0, rich: "original" }, { madeFrom: "A" }), row(3, { n: 3, rich: "new" })])
  await withChanges(given, (changes) => Effect.gen(function* () {
    assert.deepEqual(yield* changes.oneWay({ key, from: data("B", newer), to: data("C", old), before: "A" }), [{ state: old.id, name: "rich" }])
    const failed = yield* Effect.flip(changes.takeBack(reverse(data("B", newer))))
    assert.ok(failed._tag === "MigrationFailed"); assert.equal(failed.reason, "one-way")
  }))
  assert.equal(given.seen.stages, 0)
  assert.equal(given.seen.writes, 0)
})

test("a lineage claim with no matching owner/item is corruption, never a new row", async () => {
  const given = setup()
  given.store("B", [row(3, { n: 3, rich: "new" }, { madeFrom: "A" })])
  const failure = await withChanges(given, (changes) => Effect.flip(changes.takeBack(reverse())))
  assert.equal(failure._tag, "StorageFailed")
  assert.equal(given.seen.stages, 0)
})

test("an equal ordinary write needs down; an invalid reverse result refuses instead of repairing", async () => {
  const given = setup()
  given.store("B", [row(0, { n: 0, rich: "default" })])
  given.modules.set("B/steps/rich.js", { default: defineStep<Old, Rich>({ up: conversion.up, down: () => ({ n: Number.NaN }), examples: [{ n: 0 }] }) })
  const failure = await withChanges(given, (changes) => Effect.flip(changes.takeBack(reverse())))
  assert.ok(failure._tag === "MigrationFailed"); assert.equal(failure.reason, "bad-value")
  assert.deepEqual(given.records("C"), [])
  assert.equal(given.records("B").length, 1)
})

test("before-update choice has older lineage: never infer untouched from mere madeFrom presence", async () => {
  const given = setup()
  given.store("A", [row(0, { n: 0 }, { madeFrom: "even-older" })])
  given.store("B", [row(0, { n: 100, rich: "must not restore" }, { madeFrom: "A" })])
  await withChanges(given, (changes) => changes.migrate({ key, from: data("A", old), to: data("D", rich), later: data("B", rich), keep: ["A", "B"] }))
  assert.deepEqual(given.records("D"), [row(0, { n: 0, rich: "default" }, { madeFrom: "A" })])
})

test("a whole removed state restores from before, while newer-only state is retained for a compatible branch", async () => {
  const given = setup()
  const olderOnly = state({ id: "acme/board/older-only" })
  const newerOnly = state({ id: "acme/board/newer-only" })
  given.store("A", [row(0, { n: 0 }), row(1, 42, { state: olderOnly.id, madeFrom: "oldest" })])
  given.store("B", [row(0, { n: 0, rich: "rich" }, { madeFrom: "A" }), row(5, 55, { state: newerOnly.id })])
  await withChanges(given, (changes) => Effect.gen(function* () {
    yield* changes.takeBack(reverse(data("B", rich, newerOnly), data("C", old, olderOnly)))
    assert.deepEqual(given.records("C"), [row(0, { n: 0 }, { madeFrom: "B" }), row(1, 42, { state: olderOnly.id })])
    yield* changes.migrate({ key, from: data("C", old, olderOnly), to: data("D", rich, newerOnly), later: data("B", rich, newerOnly), keep: ["A", "B", "C"] })
  }))
  assert.deepEqual(given.records("D"), [row(0, { n: 0, rich: "rich" }, { madeFrom: "C" }), row(5, 55, { state: newerOnly.id, madeFrom: "C" })])
})

test("fresh reintroduction never resurrects records by name from an unrelated earlier set", async () => {
  const given = world()
  given.store("A", [row(0)])
  await withChanges(given, (changes) => changes.migrate({ key, from: data("B"), to: data("C", state()), keep: ["A", "B"] }))
  assert.deepEqual(given.records("C"), [])
})


test("generated values exercise all three reverse steps for records ordinarily written at equal bytes", async () => {
  const given = world()
  const steps = [step("add"), step("twice"), step("negate")]
  const values = Array.from({ length: 64 }, (_, n) => (n * 7919) % 997 - 500)
  given.store("A", values.map((n, index) => row(index, n)))
  given.modules.set("B/steps/add.js", { default: defineStep<number, number>({ up: (n) => n + 7, down: (n) => n - 7, examples: [0] }) })
  given.modules.set("B/steps/twice.js", { default: defineStep<number, number>({ up: (n) => n * 2, down: (n) => n / 2, examples: [0] }) })
  given.modules.set("B/steps/negate.js", { default: defineStep<number, number>({ up: (n) => -n, down: (n) => -n, examples: [0] }) })
  await withChanges(given, (changes) => Effect.gen(function* () {
    yield* changes.migrate({ key, from: data("A", state()), to: data("B", state({ steps })), keep: ["A"] })
    given.store("B", given.records("B").map(({ madeFrom: _madeFrom, ...row }) => row))
    yield* changes.takeBack({ key, from: data("B", state({ steps })), to: data("C", state()), before: "A", keep: ["A", "B"] })
  }))
  assert.deepEqual(given.records("C"), values.map((n, index) => row(index, n, { madeFrom: "B" })))
  assert.deepEqual(given.seen.loads.slice(-3), ["B/steps/negate.js", "B/steps/twice.js", "B/steps/add.js"])
})

test("a no-step wider enum can refuse preserving edits without selecting the old snapshot", async () => {
  const given = world()
  const older = state({ value: { enum: ["a"] }, initial: "a" })
  const newer = state({ value: { enum: ["a", "b"] }, initial: "a" })
  given.store("A", [row(0, "a")])
  given.store("B", [row(0, "b")])
  const failure = await withChanges(given, (changes) => Effect.flip(changes.takeBack({ key, from: data("B", newer), to: data("C", older), before: "A", keep: ["A", "B"] })))
  assert.ok(failure._tag === "MigrationFailed"); assert.equal(failure.reason, "bad-value")
  assert.deepEqual(given.records("C"), [])
  assert.deepEqual(given.records("A"), [row(0, "a")])
})


test("object removal between preflight and staging cannot restore an old cached record", async () => {
  const given = setup()
  given.store("B", [row(0, { n: 0, rich: "original" }, { madeFrom: "A" })])
  given.seen.beforeStage = () => Effect.sync(() => { given.store("A", []); given.store("B", []) })
  await withChanges(given, (changes) => changes.takeBack(reverse()))
  assert.deepEqual(given.records("C"), [])
  assert.equal(given.seen.writes, 0)
})


test("untouched null snapshot is restored exactly without running a broken reverse step", async () => {
  const given = world()
  const nullable = state({ value: { anyOf: [{ type: "number" }, { type: "null" }] }, initial: null })
  const numbered = state({ value: { type: "number" }, initial: 0, steps: [step("number")] })
  let reverseCalls = 0
  given.store("A", [row(0, null)])
  given.modules.set("B/steps/number.js", { default: defineStep<number | null, number>({
    up: (value) => value === null ? 0 : value,
    down: () => { reverseCalls++; throw new Error("untouched records must not run down") },
    examples: [null],
  }) })
  await withChanges(given, (changes) => Effect.gen(function* () {
    yield* changes.migrate({ key, from: data("A", nullable), to: data("B", numbered), keep: ["A"] })
    assert.deepEqual(given.records("B"), [row(0, 0, { madeFrom: "A" })])
    yield* changes.takeBack({ key, from: data("B", numbered), to: data("C", nullable), before: "A", keep: ["A", "B"] })
  }))
  assert.deepEqual(given.records("C"), [row(0, null, { madeFrom: "B" })])
  assert.deepEqual(given.records("A"), [row(0, null)])
  assert.deepEqual(given.records("B"), [row(0, 0, { madeFrom: "A" })])
  assert.equal(reverseCalls, 0)
})
