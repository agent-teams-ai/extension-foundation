/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { canonicalJson } from "../../../src/features/manifest/index.ts"

const refused = (value: unknown): void => {
  assert.throws(() => Reflect.apply(canonicalJson, undefined, [value]), TypeError)
}

test("keys are sorted by UTF-16 code units without whitespace", () => {
  assert.equal(canonicalJson({ b: 1, a: [true, null], é: "x", z: {} }), '{"a":[true,null],"b":1,"z":{},"é":"x"}')
})

test("numbers are written as JSON.stringify writes them", () => {
  assert.equal(canonicalJson(-0), "0")
  assert.equal(canonicalJson(1e21), "1e+21")
})

test("values that are not JSON are refused", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, { a: [undefined] }, { a: { b: undefined } }, () => 1, new Date(0)]) refused(value)
})

test("a lone surrogate is refused in a value and in a key", () => {
  refused(["\uD800"])
  refused({ "\uDC00": 1 })
})

test("a link to a place is JSON data", () => {
  assert.equal(canonicalJson({ target: "acme/meetings/summary-page", input: { meetingId: "m1" } }), '{"input":{"meetingId":"m1"},"target":"acme/meetings/summary-page"}')
})
