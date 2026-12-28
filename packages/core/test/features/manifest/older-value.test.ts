import assert from "node:assert/strict"
import test from "node:test"
import { olderValue } from "../../../src/features/manifest/index.ts"
import type { JsonSchema } from "../../../src/features/manifest/index.ts"

const text = { type: "string" }
const old: JsonSchema = { type: "object", properties: { title: text }, required: ["title"], additionalProperties: false }

test("keep a valid value exactly and project only excluded closed fields on a copy", () => {
  const value = { title: "Saved", extra: { nested: true } }
  assert.deepEqual(olderValue({ ...old, additionalProperties: true }, value), { ok: true, value })
  assert.deepEqual(olderValue(old, value), { ok: true, value: { title: "Saved" } })
  assert.deepEqual(value, { title: "Saved", extra: { nested: true } })
  assert.deepEqual(olderValue(old, { title: 3 }), { ok: false, reason: "invalid" })
  assert.deepEqual(olderValue({ enum: ["a"] }, "new"), { ok: false, reason: "invalid" })
})

test("nested arrays, dictionaries and intersections remove only excluded fields", () => {
  const list: JsonSchema = { type: "array", items: old }
  assert.deepEqual(olderValue(list, [{ title: "A", hidden: true }]), { ok: true, value: [{ title: "A" }] })
  assert.deepEqual(olderValue({ type: "object", additionalProperties: list }, { team: [{ title: "B", hidden: true }] }), { ok: true, value: { team: [{ title: "B" }] } })
  assert.deepEqual(olderValue({ allOf: [old, { properties: { title: { minLength: 1 } } }] }, { title: "C", hidden: true }), { ok: true, value: { title: "C" } })
})

test("union alternatives must prove one canonical answer, independent of order", () => {
  const other = { type: "object", properties: { other: text }, required: ["other"], additionalProperties: false }
  for (const anyOf of [[old, other], [other, old]]) {
    assert.deepEqual(olderValue({ anyOf }, { title: "A", other: "B", hidden: true }), { ok: false, reason: "ambiguous" })
  }
  assert.deepEqual(olderValue({ anyOf: [old, { ...old, description: "same" }] }, { title: "A", hidden: true }), { ok: true, value: { title: "A" } })
})

test("projection refuses oversized, excessively deep and over-budget work", () => {
  assert.deepEqual(olderValue({ type: "string" }, "x".repeat(1_048_577)), { ok: false, reason: "limit" })
  const rows = Array.from({ length: 100_001 }, () => 1)
  assert.deepEqual(olderValue({}, rows), { ok: false, reason: "limit" })
})
