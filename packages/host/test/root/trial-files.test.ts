import assert from "node:assert/strict"
import { test } from "node:test"
import { packageDigest } from "@extension-foundation/core"
import { trialFiles } from "../../src/trial/files.ts"
import { encode, manifestFor, sha256 } from "../features/packages/support.ts"

test("trial resources own their bytes and reject an unauthenticated tuple", async () => {
  const original = encode("export const value = 1")
  const manifest = manifestFor({ "views/main.js": original })
  const digest = packageDigest(manifest, sha256)
  const files = trialFiles(() => {})
  const input = Uint8Array.from(original)
  await files.put({ digest, manifest, files: new Map([["views/main.js", input]]) })
  input[0] = 0
  const file = { packageDigest: digest, path: "views/main.js", fileDigest: manifest.files[0]!.digest, size: original.length }
  const signal = new AbortController().signal
  const read = await files.read(file, signal)
  assert.deepEqual(read, original)
  read[0] = 0
  assert.deepEqual(await files.read(file, signal), original)
  await assert.rejects(files.read({ ...file, fileDigest: "sha256:" + "0".repeat(64) }, signal), { code: "resource-unavailable" })
  await files.remove(digest)
  await assert.rejects(files.read(file, signal), { code: "resource-unavailable" })
})

test("the 5 MiB resource limit admits the exact bound and refuses more", async () => {
  const size = 5 * 1024 * 1024
  const exact = new Uint8Array(size)
  const manifest = manifestFor({ "views/main.js": exact })
  const digest = packageDigest(manifest, sha256)
  const files = trialFiles(() => {})
  await files.put({ digest, manifest, files: new Map([["views/main.js", exact]]) })
  const file = { packageDigest: digest, path: "views/main.js", fileDigest: manifest.files[0]!.digest, size }
  assert.equal((await files.read(file, new AbortController().signal)).length, size)
  await assert.rejects(files.read({ ...file, size: size + 1 }, new AbortController().signal), { code: "resource-unavailable" })
})
