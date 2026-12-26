/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { createPackageEntryGate } from "../../../src/features/package/index.ts"

test("entry byte and count bounds are inclusive and refusals are terminal", () => {
  const megabyte = 1_048_576
  const files = createPackageEntryGate()
  for (let index = 0; index < 5; index++) {
    assert.equal(files({ path: `package/f${index}`, type: "file", size: 10 * megabyte }), undefined)
  }
  assert.equal(files({ path: "package/extra", type: "file", size: 1 }), "too-large")
  assert.equal(files({ path: "package/empty", type: "file", size: 0 }), "too-large")
  const oversized = createPackageEntryGate()
  assert.equal(oversized({ path: "package/big", type: "file", size: 10 * megabyte + 1 }), "too-large")
  const entries = createPackageEntryGate()
  for (let index = 0; index < 2_000; index++) {
    assert.equal(entries({ path: `package/d${index}/`, type: "directory", size: 0 }), undefined)
  }
  assert.equal(entries({ path: "package/last", type: "directory", size: 0 }), "too-large")
})

test("one entry gate owns one archive and refuses malformed sizes and root aliases", () => {
  for (const size of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    const gate = createPackageEntryGate()
    assert.equal(gate({ path: "package/a", type: "file", size }), "bad-archive")
    assert.equal(gate({ path: "package/b", type: "file", size: 0 }), "bad-archive")
  }
  const first = createPackageEntryGate()
  assert.equal(first({ path: "package/", type: "directory", size: 0 }), undefined)
  assert.equal(first({ path: "package", type: "directory", size: 0 }), "bad-path")
  assert.equal(createPackageEntryGate()({ path: "package/", type: "directory", size: 0 }), undefined)
  const longest = createPackageEntryGate()
  assert.equal(longest({ path: `package/${"a".repeat(192)}`, type: "file", size: 0 }), undefined)
  assert.equal(longest({ path: `package/${"b".repeat(193)}`, type: "file", size: 0 }), "bad-path")
})
