import assert from "node:assert/strict"
import test from "node:test"
import { createClaimFrameReceiver } from "../../../src/client/claim-frame-receiver.ts"

const digest = "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
const frame = JSON.stringify({ kind: "asset-frame", id: 1, offset: 0, total: 3, digest, data: "YWJj" })
const complete = JSON.stringify({ kind: "asset-complete", id: 1 })
const crypto = { digest: async (_algorithm: "SHA-256", bytes: Uint8Array<ArrayBuffer>) => globalThis.crypto.subtle.digest("SHA-256", bytes) }

test("claim frames require verified content and terminal before transfer", async () => {
  const receiver = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
  assert.deepEqual(await receiver.frame(frame), { offset: 0, final: true })
  assert.equal(new TextDecoder().decode(receiver.complete(complete)), "abc")
  assert.throws(() => receiver.complete(complete))
  await receiver.close()
})

test("ordered multi-frame input verifies before final acknowledgement", async () => {
  const receiver = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
  const first = JSON.stringify({ kind: "asset-frame", id: 1, offset: 0, total: 3, digest, data: "YQ==" })
  const last = JSON.stringify({ kind: "asset-frame", id: 1, offset: 1, total: 3, digest, data: "YmM=" })
  assert.deepEqual(await receiver.frame(first), { offset: 0, final: false })
  assert.deepEqual(await receiver.frame(last), { offset: 1, final: true })
  assert.equal(new TextDecoder().decode(receiver.complete(complete)), "abc")
  await receiver.close()
})

test("invalid frame or digest cannot be recovered into a completed transfer", async () => {
  for (const text of [JSON.stringify({ kind: "asset-frame", id: 2, offset: 0, total: 3, digest, data: "YWJj" }),
    JSON.stringify({ kind: "asset-frame", id: 1, offset: 0, total: 3, digest, data: "YWJk" })]) {
    const receiver = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
    await assert.rejects(receiver.frame(text))
    await assert.rejects(receiver.frame(frame))
    assert.throws(() => receiver.complete(complete))
    await receiver.close()
  }
  const early = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
  assert.throws(() => early.complete(complete))
  await assert.rejects(early.frame(frame))
  await early.close()
  const wrongOffset = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
  await assert.rejects(wrongOffset.frame(JSON.stringify({ kind: "asset-frame", id: 1, offset: 1, total: 3, digest, data: "YQ==" })))
  await wrongOffset.close()
  const terminal = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto })
  await terminal.frame(frame)
  assert.throws(() => terminal.complete(JSON.stringify({ kind: "asset-complete", id: 2 })))
  assert.throws(() => terminal.complete(complete))
  await terminal.close()
})

test("close retains parser custody until an in-flight digest settles", async () => {
  const digestResult = Promise.withResolvers<ArrayBuffer>()
  const entered = Promise.withResolvers<void>()
  const receiver = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto: { digest: () => {
    entered.resolve(); return digestResult.promise
  } } })
  const pending = receiver.frame(frame)
  const refused = assert.rejects(pending)
  await entered.promise
  const closing = receiver.close()
  assert.equal(receiver.close(), closing)
  let settled = false
  void closing.then(() => { settled = true })
  await Promise.resolve()
  assert.equal(settled, false)
  digestResult.resolve(new Uint8Array(32).buffer)
  await refused
  await closing
  assert.equal(settled, true)
})

test("a concurrent frame during digest rejects and fences the first", async () => {
  const digestResult = Promise.withResolvers<ArrayBuffer>()
  const entered = Promise.withResolvers<void>()
  const receiver = createClaimFrameReceiver({ parserBytes: 12_000_000, crypto: { digest: () => {
    entered.resolve(); return digestResult.promise
  } } })
  const first = receiver.frame(frame)
  const rejected = assert.rejects(first)
  await entered.promise
  await assert.rejects(receiver.frame(frame))
  digestResult.resolve(new Uint8Array(32).buffer)
  await rejected
  assert.throws(() => receiver.complete(complete))
  await receiver.close()
})
