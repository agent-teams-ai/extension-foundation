import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"
import { verifiedResource } from "../../../src/features/plugin-instance/adapters/verified-files.ts"

test("verified resources return an authenticated private snapshot", () => {
  const source = new Uint8Array(new SharedArrayBuffer(3))
  source.set([1, 2, 3])
  const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "view.js", size: source.length,
    fileDigest: `sha256:${createHash("sha256").update(source).digest("hex")}` }
  const result = verifiedResource(file, source, new AbortController().signal)
  source[0] = 9
  assert.deepEqual([...result], [1, 2, 3])
  assert.throws(() => verifiedResource(file, source, new AbortController().signal), { name: "PluginFileUnavailable" })
})
