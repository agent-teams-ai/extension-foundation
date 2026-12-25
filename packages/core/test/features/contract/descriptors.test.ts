/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { commands, defineItem, defineNeeds, defineOperation, definePlugin, definePoint, defineState, schedule, tab } from "../../../src/features/contract/index.ts"
import type { DescribedContribution, Plugin } from "../../../src/features/contract/index.ts"
import { issues } from "./chain/app.ts"
import history from "./chain/history/plugin.ts"
import projects from "./chain/projects/plugin.ts"
import rules from "./chain/rules/plugin.ts"

const mark = Symbol.for("extension-foundation.described")
const assertDescribed = (value: object): void => {
  assert.ok(Object.isFrozen(value))
  assert.deepEqual(Object.getOwnPropertyDescriptor(value, mark), { value: true, writable: false, enumerable: false, configurable: false })
}
const assertPlugin = (plugin: Plugin): void => {
  assertDescribed(plugin)
  assert.ok(Object.isFrozen(plugin.contributes))
  for (const contribution of plugin.contributes) assertDescribed(contribution)
}
const summary = (contribution: DescribedContribution): readonly unknown[] =>
  [contribution.name, contribution.action, contribution.target]

test("the chain plugins are frozen descriptions", () => {
  for (const plugin of [projects, history, rules]) assertPlugin(plugin)
  assert.deepEqual(projects.contributes.map(summary), [
    ["overview", "add", "acme/projects/tabs"],
    ["main", "handle", "acme/projects/create-task"],
  ])
  assert.deepEqual(history.contributes.map(summary), [
    ["tab", "add", "acme/projects/tabs"],
    ["refresh", "add", "host/schedule"],
  ])
  assert.deepEqual(rules.contributes.map(summary), [
    ["risk", "add", "bob/history/entry-panels"],
    ["shorter", "change", "bob/history/tab"],
    ["title", "check", "acme/projects/create-task"],
    ["prefix", "wrap", "acme/projects/create-task"],
    ["count", "observe", "acme/projects/create-task"],
    ["local", "replace", "acme/projects/create-task"],
  ])
})

test("describing a plugin calls no file loader", () => {
  let calls = 0
  const run = () => { calls += 1; return Promise.resolve({ run: async () => {} }) }
  const view = () => { calls += 1; return Promise.resolve({ default: () => null }) }
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const plugin = definePlugin({ id: "a/b", contributes: [
    place.add("page", { title: "Page", view }),
    schedule.add("tick", { every: "1h", run }),
  ] })
  assert.equal(calls, 0)
  assert.equal(plugin.contributes[0]?.views?.[0]?.load, view)
  assert.equal(plugin.contributes[1]?.load, run)
})

test("a use remembers its source and keeps what on and with set", () => {
  const bound = issues.create.on({ project: "projectId" })
  const needs = defineNeeds(bound, issues.create)
  const sources: unknown = Reflect.get(needs, "of")
  assert.ok(Array.isArray(sources))
  assert.deepEqual(Reflect.get(needs, "uses"), [{ id: "acme/issues.create", on: { project: "projectId" } }, { id: "acme/issues.create" }])
  assert.deepEqual(sources.map((source: unknown) => Reflect.get(Object(source), "kind")), ["capability", "capability"])
  const withOn: unknown = Reflect.apply(Reflect.get(bound, "with"), undefined, [{ optional: true, why: "w" }])
  assert.deepEqual(Reflect.get(Object(withOn), "use"), { id: "acme/issues.create", on: { project: "projectId" }, optional: true, why: "w" })
})

test("commands declare the operation they run and items are named by their ID", () => {
  const operation = defineOperation("a/b/go", { input: Type.Object({}), output: Type.Null() })
  const command = commands.add("go", { title: "Go", run: operation })
  assert.deepEqual(command.fields, { title: "Go", run: "a/b/go" })
  assert.deepEqual(command.uses.map((use) => use.use), [{ id: "a/b/go" }])
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const item = defineItem(place, "a/b/first", { allow: ["change"] })
  assert.equal(item.change("renamed", { title: "x" }).target, "a/b/first")
  assert.equal(place.add(item, { title: "x", view: async () => ({ default: () => null }) }).name, "first")
})

test("state defaults are explicit", () => {
  const state = defineState("a/b/s", { value: Type.String(), initial: "" })
  assert.equal(Reflect.get(state, "keep"), "always")
  assert.equal(Reflect.get(state, "for"), "person")
  assert.deepEqual(Reflect.get(state, "allow"), [])
})

test("definePlugin refuses undescribed and repeated contributions", () => {
  const plain: unknown = { name: "x" }
  assert.throws(() => Reflect.apply(definePlugin, undefined, [{ id: "a/b", contributes: [plain] }]), { name: "TypeError", message: /a\/b.*"x"/ })
  const title = schedule.add("title", { every: "1h", run: async () => ({ run: async () => {} }) })
  assert.throws(() => definePlugin({ id: "a/b", contributes: [title, title] }), { name: "TypeError", message: /title/ })
})
