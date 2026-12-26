import assert from "node:assert/strict"
import test from "node:test"
import type { Json, NeedUse } from "@extension-foundation/core"
import { mayCall, outerInputOf } from "../../../src/features/plugin-instance/domain/bound-use.ts"

const target = "bob/history/list"
const bound: NeedUse = { id: target, on: { project: "projectId" } }
const outer = { projectId: { id: "p1", team: "t" } }
const call = (uses: readonly NeedUse[], input: unknown, from: unknown = outer) => mayCall(uses, { target, input }, from)

test("a use without a limit allows its own target only", () => {
  assert.ok(call([{ id: target }], null, undefined))
  assert.ok(call([{ id: target, on: "every" }], { project: "any" }, undefined))
  assert.ok(!call([{ id: "bob/history/other" }], {}))
  assert.ok(!call([], {}))
})

test("on compares the field of the call with the field of the outer input by value", () => {
  assert.ok(call([bound], { project: { team: "t", id: "p1" } }))
  assert.ok(!call([bound], { project: { id: "p2", team: "t" } }))
  assert.ok(!call([bound], {}))
  assert.ok(!call([bound], null))
  assert.ok(!call([bound], { project: outer.projectId }, {}))
  assert.ok(!call([bound], { project: outer.projectId }, null))
  assert.ok(!call([bound], { project: Number.NaN }, { projectId: Number.NaN }))
})

test("inherited fields do not bind", () => {
  const use: NeedUse = { id: target, on: { toString: "toString" } }
  assert.ok(!call([use], {}, {}))
})

test("every part must match, and one entry that allows is enough", () => {
  const two: NeedUse = { id: target, on: { project: "projectId", board: "boardId" } }
  const input = { project: 1, board: 2 }
  assert.ok(call([two], input, { projectId: 1, boardId: 2 }))
  assert.ok(!call([two], input, { projectId: 1, boardId: 3 }))
  assert.ok(call([two, { id: target, on: { board: "boardId" } }], input, { projectId: 9, boardId: 2 }))
})

test("a limit is left to the decision about access; settings are refused and an empty map binds nothing", () => {
  assert.ok(call([{ id: target, only: {} }], {}))
  assert.ok(call([{ id: target, on: "every", only: { max: 1 } }], {}))
  assert.ok(!call([{ id: target, on: { project: "projectId" }, only: {} }], { project: "other" }))
  assert.ok(!call([{ id: target, on: { project: { setting: "project" } } }], { project: "p" }))
  assert.ok(!call([{ id: target, on: {} }], {}))
})

test("the outer input is that of the operation this run serves", () => {
  const input = { projectId: "p" }
  for (const action of ["handle", "check", "wrap", "replace"] as const) {
    assert.deepEqual(outerInputOf(action, input), input)
  }
  assert.deepEqual(outerInputOf("observe", { input, output: null }), input)
  assert.equal(outerInputOf("observe", { id: "e", data: input }), undefined)
  assert.equal(outerInputOf("add", input), undefined)
})

test("6: a setting in `on` is compared with the value of this setting; a secret, an unknown name or no settings allow nothing", () => {
  const use: NeedUse = { id: target, on: { project: { setting: "project" } } }
  const check = (input: unknown, settings?: { readonly [name: string]: Json }) => mayCall([use], { target, input }, outer, settings)
  assert.ok(check({ project: "p" }, { project: "p" }))
  assert.ok(!check({ project: "q" }, { project: "p" }))
  assert.ok(!check({ project: "p" }, {}))
  assert.ok(!check({ project: "p" }))
  assert.ok(!check({ project: { secret: true, name: "project" } }, { project: { secret: true, name: "project" } }))
})
