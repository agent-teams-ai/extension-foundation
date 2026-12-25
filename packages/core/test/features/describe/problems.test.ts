/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import {
  defineCapability, defineItem, defineNeeds, defineObject, defineOperation, definePlugin, definePoint, defineState, tab,
} from "../../../src/features/contract/index.ts"
import type { DescribedContribution } from "../../../src/features/contract/index.ts"
import type { Problem } from "../../../src/features/manifest/index.ts"
import { inputFor, problemsOf } from "./support.ts"
import type { Extra } from "./support.ts"

const empty = Type.Object({})
const output = Type.Null()
const load = () => Promise.resolve({ run: async () => null })
const view = () => Promise.resolve({ default: () => null })
const place = definePoint("a/b/tabs", { kind: tab, input: empty })
const save = defineOperation("a/b/save", { input: empty, output })

const problems = (contributes: readonly DescribedContribution[], definitions: readonly unknown[], extra: Extra = {}) =>
  problemsOf(inputFor(definePlugin({ id: "a/b", contributes }), definitions, extra))

const assertOnly = (found: readonly Problem[], code: string, at: string): void => {
  assert.deepEqual(found.map((problem) => [problem.code, problem.at]), [[code, at]])
  for (const { message, fix } of found) assert.ok(message !== "" && fix !== "")
}

test("a referred definition of the plugin that is not exported", () => {
  assertOnly(problems([save.handle("main", { run: load })], []), "not-exported", "a/b/main")
  assertOnly(problems([place.add("page", { title: "Page", view })], []), "not-exported", "a/b/page")
  const item = defineItem(place, "a/b/overview", { allow: [] })
  assertOnly(problems([place.add(item, { title: "Page", view })], [place]), "not-exported", "a/b/overview")
  assertOnly(problems([place.add("page", { title: "Page", uses: defineNeeds(save), view })], [place]), "not-exported", "a/b/page")
})

test("two objects with one ID, but not one object exported twice", () => {
  const twin = defineOperation("a/b/save", { input: empty, output })
  assertOnly(problems([], [save, twin]), "duplicate-id", "a/b/save")
  assert.deepEqual(problems([], [save, save]), [])
  assertOnly(problems([twin.handle("main", { run: load })], [save]), "duplicate-id", "a/b/save")
})

test("a definition outside the namespace of the plugin", () => {
  const foreign = defineState("c/d/count", { value: Type.Integer(), initial: 0 })
  assertOnly(problems([], [foreign]), "foreign-name", "c/d/count")
})

test("an action that the owner did not allow", () => {
  const closed = defineOperation("c/d/save", { input: empty, output })
  const item = defineItem(definePoint("c/d/tabs", { kind: tab, input: empty }), "c/d/tab", { allow: [] })
  const installed = [{ plugin: "c/d", version: "1.0.0" }]
  assertOnly(problems([closed.handle("main", { run: load })], [], { installed }), "action-not-allowed", "a/b/main")
  const change = defineItem(place, "a/b/open", { allow: ["change"] })
  assert.deepEqual(problems([change.change("own", { title: "Own" })], [change]), [])
  // `change` exists on every item at run time, so the ban is checked here.
  assert.ok("change" in item && typeof item.change === "function")
  const changed: unknown = item.change("shorter", { title: "Log" })
  assertOnly(problems([changed as DescribedContribution], [], { installed }), "action-not-allowed", "a/b/shorter")
})

test("a loader without a built file", () => {
  const contributes = [save.handle("main", { run: load })]
  assertOnly(problems(contributes, [save], { fileOf: () => undefined }), "unknown-loader", "a/b/main")
  const page = [place.add("page", { title: "Page", view })]
  assertOnly(problems(page, [place], { viewOf: () => undefined }), "unknown-loader", "a/b/page")
})

test("a schema keyword that a manifest may not use", () => {
  const state = defineState("a/b/name", { value: Type.String({ pattern: "a+" }), initial: "" })
  assertOnly(problems([], [state]), "schema-not-allowed", "a/b/name")
  const keys = defineState("a/b/keys", { value: Type.Record(Type.Number(), Type.String()), initial: {} })
  assertOnly(problems([], [keys]), "schema-not-allowed", "a/b/keys")
})

test("an inner need with an object and without on", () => {
  const object = defineObject("app/note").from({ id: "id" })
  const read = defineCapability("app/notes.read", { input: Type.Object({ id: Type.String() }), output, effect: "read", object })
  // @ts-expect-error the types ask for `.on(...)` as well
  const open = defineOperation("a/b/open", { input: empty, output, uses: [read] })
  assertOnly(problems([], [open]), "need-without-object", "a/b/open")
})

test("an open-ended capability without only", () => {
  const request = defineCapability("app/net.request", { input: empty, output, effect: "send", only: { schema: Type.Object({ to: Type.Array(Type.String()) }), required: true } })
  // @ts-expect-error `only` is required
  const needs = defineNeeds(request.with({ why: "Load the list" }))
  const page = place.add("page", { title: "Page", uses: needs, view })
  assertOnly(problems([page], [place]), "open-capability", "a/b/page")
})

test("all problems are collected and sorted by place, then code", () => {
  const foreign = defineState("c/d/count", { value: Type.String({ pattern: "a" }), initial: "" })
  const found = problems([save.handle("main", { run: load })], [foreign], { fileOf: () => undefined })
  assert.deepEqual(found.map((problem) => [problem.at, problem.code]), [
    ["a/b/main", "not-exported"], ["a/b/main", "unknown-loader"], ["c/d/count", "foreign-name"], ["c/d/count", "schema-not-allowed"],
  ])
})

test("a contribution named like a definition of the plugin, except the add of that item", () => {
  assertOnly(problems([save.handle("save", { run: load })], [save]), "duplicate-id", "a/b/save")
  assertOnly(problems([place.add("tabs", { title: "Page", view })], [place]), "duplicate-id", "a/b/tabs")
  const count = defineState("a/b/count", { value: Type.Integer(), initial: 0 })
  assertOnly(problems([save.handle("count", { run: load })], [save, count]), "duplicate-id", "a/b/count")
  const item = defineItem(place, "a/b/overview", { allow: ["change"] })
  assert.deepEqual(problems([place.add(item, { title: "Page", view })], [place, item]), [])
  assertOnly(problems([place.add("overview", { title: "Page", view })], [place, item]), "duplicate-id", "a/b/overview")
  assertOnly(problems([item.change("overview", { title: "Own" })], [place, item]), "duplicate-id", "a/b/overview")
})

const note = defineObject("app/note").from({ id: "id" })
const readNote = defineCapability("app/notes.read", { input: Type.Object({ id: Type.String() }), output, effect: "read", object: note })
const open = defineOperation("a/b/open", { input: Type.Object({ id: Type.String() }), output, allow: ["replace"] })

test("the code that answers an operation says which object its need touches", () => {
  for (const [make, at] of [[open.handle, "a/b/main"], [open.replace, "a/b/main"]] as const) {
    assertOnly(problems([make("main", { uses: defineNeeds(readNote), run: load })], [open]), "need-without-object", at)
    assert.deepEqual(problems([make("main", { uses: defineNeeds(readNote.on("every")), run: load })], [open]), [])
  }
  // A view waits for the choice of the person, so it may leave the object open.
  assert.deepEqual(problems([place.add("page", { title: "Page", uses: defineNeeds(readNote), view })], [place]), [])
})

test("an inner operation that touches an object has on", () => {
  const theirs = defineOperation("c/d/save", { input: Type.Object({ id: Type.String() }), output, object: "id" })
  const free = defineOperation("c/d/list", { input: empty, output, object: "none" })
  const installed = [{ plugin: "c/d", version: "1.0.0" }]
  // @ts-expect-error the types ask for `.on(...)` as well
  const outer = defineOperation("a/b/outer", { input: empty, output, uses: [theirs] })
  assertOnly(problems([], [outer], { installed }), "need-without-object", "a/b/outer")
  const bound = defineOperation("a/b/bound", { input: empty, output, uses: [theirs.on("every"), free] })
  assert.deepEqual(problems([], [bound], { installed }), [])
})

test("one capability ID stands for one contract", () => {
  const first = defineCapability("app/notes.list", { input: empty, output, effect: "read" })
  const second = defineCapability("app/notes.list", { input: empty, output, effect: "change" })
  const contributes = [
    place.add("one", { title: "One", uses: defineNeeds(first), view }),
    place.add("two", { title: "Two", uses: defineNeeds(second), view }),
  ]
  assertOnly(problems(contributes, [place]), "duplicate-id", "app/notes.list")
})
