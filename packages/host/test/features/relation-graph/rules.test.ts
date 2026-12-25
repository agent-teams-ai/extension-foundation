import assert from "node:assert/strict"
import test from "node:test"
import { adds, build, places, plugin, requires } from "./support.ts"

const pair = (optional: boolean) => [
  plugin("acme/a", {
    requires: [requires("acme/b")],
    opens: places("acme/a/tabs"),
    contributes: [adds("acme/a/one", "acme/b/tabs")],
  }),
  plugin("acme/b", {
    requires: [requires("acme/a", optional)],
    opens: places("acme/b/tabs"),
    contributes: [adds("acme/b/one", "acme/a/tabs")],
  }),
]

test("plugins that require each other are a cycle", async () => {
  const relations = await build(pair(false))
  assert.deepEqual(relations.cycles(), { complete: true, items: [["acme/a", "acme/b"]] })
})

test("an optional requirement and mutual additions are not a cycle", async () => {
  const relations = await build(pair(true))
  assert.deepEqual(relations.cycles(), { complete: true, items: [] })
  assert.deepEqual(relations.impact("acme/b"), { complete: true, items: [{ plugin: "acme/a", because: "acme/b" }] })
  assert.deepEqual(relations.impact("acme/a"), { complete: true, items: [] })
})

const diamond = [
  plugin("acme/base"),
  plugin("acme/left", { requires: [requires("acme/base")] }),
  plugin("acme/right", { requires: [requires("acme/base")] }),
  plugin("acme/top", { requires: [requires("acme/right"), requires("acme/left")] }),
]

test("the nearest cause and the path are the smallest among equals", async () => {
  const relations = await build(diamond)
  assert.deepEqual(relations.impact("acme/base").items, [
    { plugin: "acme/left", because: "acme/base" },
    { plugin: "acme/right", because: "acme/base" },
    { plugin: "acme/top", because: "acme/left" },
  ])
  assert.deepEqual(
    relations.path("plugin:acme/top", "plugin:acme/base").items.map((link) => link.to),
    ["plugin:acme/left", "plugin:acme/base"],
  )
})

test("three input orders give byte-equal answers", async () => {
  const [base, left, right, top] = diamond
  assert.ok(base && left && right && top)
  const orders = [diamond, [top, right, left, base], [right, base, top, left]]
  const answers = await Promise.all(
    orders.map(async (order) => {
      const relations = await build(order)
      return JSON.stringify([
        relations.explain("plugin:acme/base"),
        relations.impact("acme/base"),
        relations.path("plugin:acme/top", "plugin:acme/base"),
        relations.cycles(),
        relations.reach("acme/top"),
      ])
    }),
  )
  assert.equal(answers[1], answers[0])
  assert.equal(answers[2], answers[0])
})

test("an answer keeps the first 1,000 items and says it is incomplete", async () => {
  const contributes = Array.from({ length: 1200 }, (_, index) =>
    adds(`acme/many/n${String(index).padStart(4, "0")}`, "acme/many/tabs"),
  )
  const relations = await build([plugin("acme/many", { opens: places("acme/many/tabs"), contributes })])
  const answer = relations.explain("place:acme/many/tabs")
  assert.equal(answer.complete, false)
  assert.equal(answer.items.length, 1000)
  assert.equal(answer.items[0]?.contribution, "acme/many/n0000")
  assert.equal(answer.items[999]?.contribution, "acme/many/n0999")
})

test("an observed target that nobody opens is a missing operation", async () => {
  const relations = await build([
    plugin("acme/watcher", {
      requires: [requires("acme/gone")],
      contributes: [{ id: "acme/watcher/seen", action: "observe", target: "acme/gone/changed", fields: {}, uses: [] }],
    }),
  ])
  assert.deepEqual(relations.explain("event:acme/gone/changed").items, [])
  assert.deepEqual(relations.explain("operation:acme/gone/changed").items, [
    { from: "plugin:acme/watcher", to: "operation:acme/gone/changed", kind: "observe", contribution: "acme/watcher/seen" },
  ])
})

test("the links of an answer cannot be changed", async () => {
  const relations = await build(diamond)
  assert.ok(relations.explain("plugin:acme/base").items.every((link) => Object.isFrozen(link)))
})
