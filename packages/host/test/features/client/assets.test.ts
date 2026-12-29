import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { createPluginClient } from "../../../src/client/index.ts"
import type { Transport, ViewItem } from "../../../src/client/index.ts"
import { FakeTimer, MemoryTransport, watchOf } from "./transport.ts"

const digest = "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
const empty = "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
const item: ViewItem = { id: "acme/p/tab", contribution: "acme/p/tab", plugin: "acme/p", version: "1.0.0",
  digest: `sha256:${"0".repeat(64)}`, pluginTitle: "P", fields: {}, uses: [], from: { reference: "source" },
  views: [{ web: "view.js", styles: "shared", html: false }] }

async function setup(crypto: Pick<SubtleCrypto, "digest"> = globalThis.crypto.subtle,
  budgetBytes = 25_000_000, maxTransfers = 4) {
  const memory = new MemoryTransport(), opened = memory.opened()
  const waiting = new Map<string, () => void>()
  const transport: Transport = { open: on => {
    const socket = memory.open(on)
    return { close: socket.close, send: text => {
      socket.send(text)
      const value: unknown = JSON.parse(text)
      if (typeof value === "object" && value !== null && "kind" in value && value.kind === "asset-ack"
        && "id" in value && "offset" in value) waiting.get(`${value.id}:${value.offset}`)?.()
    } }
  } }
  const client = createPluginClient({ transport, timer: new FakeTimer(), assets: { budgetBytes, maxTransfers, crypto } })
  const peer = await opened, place = client.place("acme/tabs")
  place.watch(() => {})
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: JSON.parse(JSON.stringify([item])) as Json })
  const ack = (id: number, offset: number): Promise<void> => new Promise(resolve => { waiting.set(`${id}:${offset}`, resolve) })
  return { client, peer, selected: place.read()![0]!, ack }
}
function request(peer: Awaited<ReturnType<typeof setup>>["peer"]) {
  const message = peer.messages.findLast(value => value.kind === "asset")
  if (message?.kind !== "asset") throw new Error("missing asset request")
  return message.id
}

test("an authorized asset is exposed only after ordered frames, their acknowledgements and complete", async t => {
  const { client, peer, selected, ack } = await setup(); t.after(client.close)
  const abort = new AbortController(), pending = client.viewFile(selected, 0, "web", abort.signal), id = request(peer)
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YQ==" })
  const lastAck = ack(id, 1)
  peer.deliver({ kind: "asset-frame", id, offset: 1, total: 3, digest, data: "YmM=" })
  await lastAck
  assert.deepEqual(peer.messages.filter(value => value.kind === "asset-ack"), [
    { kind: "asset-ack", id, offset: 0 }, { kind: "asset-ack", id, offset: 1 },
  ])
  peer.deliver({ kind: "asset-complete", id })
  assert.equal(new TextDecoder().decode(await pending), "abc")
  const zero = client.viewFile(selected, 0, "web", abort.signal), emptyId = request(peer)
  assert.ok(emptyId > id)
  const emptyAck = ack(emptyId, 0)
  peer.deliver({ kind: "asset-frame", id: emptyId, offset: 0, total: 0, digest: empty, data: "" })
  await emptyAck
  peer.deliver({ kind: "asset-complete", id: emptyId })
  assert.equal((await zero).length, 0)
})

test("bad frames, incorrect hash, cancellation and old connections never yield bytes", async t => {
  const { client, peer, selected } = await setup(); t.after(client.close)
  for (const frames of [
    [{ offset: 1, total: 3, digest, data: "YQ==" }],
    [{ offset: 0, total: 3, digest, data: "YR==" }],
    [{ offset: 0, total: 3, digest, data: "YQ==" }, { offset: 0, total: 3, digest, data: "YQ==" }],
    [{ offset: 0, total: 3, digest, data: "YQ==" }, { offset: 1, total: 4, digest, data: "YmM=" }],
    [{ offset: 0, total: 5 * 1024 * 1024 + 1, digest, data: "YQ==" }],
  ]) {
    const pending = client.viewFile(selected, 0, "web", new AbortController().signal), id = request(peer)
    const refused = assert.rejects(pending)
    for (const frame of frames) peer.deliver({ kind: "asset-frame", id, ...frame })
    await refused
    peer.deliver({ kind: "asset-aborted", id })
  }
  const corrupt = client.viewFile(selected, 0, "web", new AbortController().signal), id = request(peer)
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YWJk" })
  await assert.rejects(corrupt)
  peer.deliver({ kind: "asset-aborted", id })
  const abort = new AbortController(), cancelled = client.viewFile(selected, 0, "web", abort.signal), cancelledId = request(peer)
  const refused = assert.rejects(cancelled); abort.abort(); await refused
  peer.deliver({ kind: "asset-frame", id: cancelledId, offset: 0, total: 3, digest, data: "YWJj" })
  assert.ok(peer.messages.some(message => message.kind === "asset-ack" && message.id === cancelledId && message.offset === 0))
  peer.deliver({ kind: "asset-aborted", id: cancelledId })
  const lost = client.viewFile(selected, 0, "web", new AbortController().signal)
  const rejected = assert.rejects(lost); peer.disconnect(); await rejected
})


test("cancel during a native digest retains budget until the digest settles", async t => {
  let continueDigest = (): void => {}
  let digestStarted = (): void => {}
  const gate = new Promise<void>(resolve => { continueDigest = resolve })
  const started = new Promise<void>(resolve => { digestStarted = resolve })
  const crypto: Pick<SubtleCrypto, "digest"> = { digest: async (algorithm, data) => {
    digestStarted(); await gate
    return globalThis.crypto.subtle.digest(algorithm, data)
  } }
  const { client, peer, selected } = await setup(crypto, 2 * (9 * 1_048_576 + 2 * 786_432 + 10 * 8192) + 70, 2); t.after(client.close)
  const abort = new AbortController(), first = client.viewFile(selected, 0, "web", abort.signal), id = request(peer)
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YWJj" })
  await started
  const firstRefused = assert.rejects(first); abort.abort(); await firstRefused
  const blocked = client.viewFile(selected, 0, "web", new AbortController().signal), blockedId = request(peer)
  const blockedRefused = assert.rejects(blocked)
  peer.deliver({ kind: "asset-frame", id: blockedId, offset: 0, total: 3, digest, data: "YWJj" })
  await blockedRefused
  const stopAt = peer.messages.findIndex(message => message.kind === "stop" && message.id === blockedId)
  const ackAt = peer.messages.findIndex(message => message.kind === "asset-ack" && message.id === blockedId && message.offset === 0)
  assert.ok(stopAt >= 0 && ackAt > stopAt)
  peer.deliver({ kind: "asset-aborted", id: blockedId })
  peer.deliver({ kind: "asset-aborted", id })
  continueDigest()
})


test("a cancelled slot remains bounded until the late frame is acknowledged and Host aborts", async t => {
  const { client, peer, selected } = await setup(globalThis.crypto.subtle, 12_000_000, 1); t.after(client.close)
  const abort = new AbortController(), first = client.viewFile(selected, 0, "web", abort.signal), id = request(peer)
  const refused = assert.rejects(first); abort.abort(); await refused
  await assert.rejects(client.viewFile(selected, 0, "web", new AbortController().signal))
  assert.equal(peer.messages.filter(message => message.kind === "asset").length, 1)
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YWJj" })
  assert.ok(peer.messages.some(message => message.kind === "asset-ack" && message.id === id && message.offset === 0))
  await assert.rejects(client.viewFile(selected, 0, "web", new AbortController().signal))
  peer.deliver({ kind: "asset-aborted", id })
  const next = client.viewFile(selected, 0, "web", new AbortController().signal), nextId = request(peer)
  assert.ok(nextId > id)
  const cancelled = assert.rejects(next)
  client.close(); await cancelled
})


test("source invalidation stops the flight and discards a late frame", async t => {
  const { client, peer, selected } = await setup(); t.after(client.close)
  const flight = client.viewFile(selected, 0, "web", new AbortController().signal), id = request(peer)
  const refused = assert.rejects(flight)
  peer.deliver({ kind: "value", id: watchOf(peer, "place").id, value: [] })
  await refused
  assert.ok(peer.messages.some(message => message.kind === "stop" && message.id === id))
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YWJj" })
  assert.ok(peer.messages.some(message => message.kind === "asset-ack" && message.id === id && message.offset === 0))
  peer.deliver({ kind: "asset-aborted", id })
})

test("a terminal complete or refusal racing cancellation releases the slot without exposing bytes", async t => {
  const { client, peer, selected, ack } = await setup(globalThis.crypto.subtle, 12_000_000, 1); t.after(client.close)
  const abort = new AbortController(), first = client.viewFile(selected, 0, "web", abort.signal), id = request(peer)
  const ready = ack(id, 0)
  peer.deliver({ kind: "asset-frame", id, offset: 0, total: 3, digest, data: "YWJj" })
  await ready
  const cancelled = assert.rejects(first); abort.abort(); await cancelled
  peer.deliver({ kind: "asset-complete", id })
  const secondAbort = new AbortController(), second = client.viewFile(selected, 0, "web", secondAbort.signal), secondId = request(peer)
  assert.ok(secondId > id)
  const secondCancelled = assert.rejects(second); secondAbort.abort(); await secondCancelled
  peer.deliver({ kind: "refused", id: secondId, code: "unavailable", retry: "never" })
  const third = client.viewFile(selected, 0, "web", new AbortController().signal), thirdId = request(peer)
  assert.ok(thirdId > secondId)
  const thirdCancelled = assert.rejects(third); client.close(); await thirdCancelled
})
