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
