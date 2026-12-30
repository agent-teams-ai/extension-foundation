import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineCollect } from "../../../src/features/contract/index.ts"

test("a collection describes an advisory contribution without loading it", () => {
  const point = defineCollect("test/document/title", { input: Type.Object({ title: Type.String() }), output: Type.Object({ text: Type.String() }) })
  let loaded = false
  const row = point.collect("review", { run: async () => { loaded = true; return { run: async () => ({ text: "finding" }) } } })
  assert.equal(row.action, "collect")
  assert.equal(row.target, "test/document/title")
  assert.equal(loaded, false)
})
