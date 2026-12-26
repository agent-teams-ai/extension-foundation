import assert from "node:assert/strict"
import test from "node:test"
import { limitCovers } from "../../../src/features/manifest/index.ts"
import type { Json } from "../../../src/features/manifest/index.ts"

const pairs: readonly (readonly [string, Json | undefined, Json | undefined, boolean])[] = [
  ["nothing granted", undefined, { max: 1 }, true],
  ["nothing granted, nothing wanted", undefined, undefined, true],
  ["a limit granted, none wanted", { max: 1 }, undefined, false],
  ["the same value", 5, 5, true],
  ["another value", 5, 4, false],
  ["a subset of a list", ["a", "b", "c"], ["c", "a"], true],
  ["a wider list", ["a"], ["a", "b"], false],
  ["the same keys, every value covered", { to: ["a", "b"], max: 1 }, { max: 1, to: ["b"] }, true],
  ["another key", { max: 1 }, { min: 1 }, false],
  ["a key more than granted", { max: 1 }, { max: 1, min: 1 }, false],
  ["a nested object", { a: { b: ["x", "y"] } }, { a: { b: ["y"] } }, true],
  ["a nested value that is wider", { a: { b: ["x"] } }, { a: { b: ["x", "y"] } }, false],
  ["a list against an object", ["a"], { a: 1 }, false],
  ["a setting in place of a text", { to: { setting: "address" } }, { to: { setting: "address" } }, true],
]

test("a granted limit covers what it allows and nothing more", () => {
  for (const [name, granted, wanted, expected] of pairs) {
    assert.equal(limitCovers(granted, wanted), expected, name)
  }
})

test("a limit that has no canonical text is not comparable", () => {
  assert.equal(limitCovers(Number.NaN, Number.NaN), false)
})
