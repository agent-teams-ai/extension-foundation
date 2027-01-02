import assert from "node:assert/strict"
import test from "node:test"
import { verifiedResource } from "../../../src/features/plugin-instance/adapters/verified-files.ts"

test("verified resources return an authenticated private snapshot", () => {
  const source = new Uint8Array(new SharedArrayBuffer(3))
  source.set([1, 2, 3])
  const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "view.js", size: source.length,
    fileDigest: "sha256:039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81" }
  const result = verifiedResource(file, source, new AbortController().signal)
  source[0] = 9
  assert.deepEqual([...result], [1, 2, 3])
  assert.throws(() => verifiedResource(file, source, new AbortController().signal), { name: "PluginFileUnavailable" })
})

test("resource snapshot uses intrinsic bounds without invoking a supplied iterator", () => {
  const source = new Uint8Array([1, 2, 3])
  Object.defineProperty(source, "length", { get: () => { throw new Error("user length getter") } })
  Object.defineProperty(source, Symbol.iterator, { value: () => { throw new Error("user iterator") } })
  const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "view.js", size: 3,
    fileDigest: "sha256:039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81" }
  assert.deepEqual([...verifiedResource(file, source, new AbortController().signal)], [1, 2, 3])
  const shorter = new Uint8Array([1, 2])
  Object.defineProperty(shorter, "length", { value: 3 })
  assert.throws(() => verifiedResource(file, shorter, new AbortController().signal), { name: "PluginFileUnavailable" })
  const longer = new Uint8Array([1, 2, 3, 4])
  assert.throws(() => verifiedResource(file, longer, new AbortController().signal), { name: "PluginFileUnavailable" })
})
