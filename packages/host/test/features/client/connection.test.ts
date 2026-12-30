import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core/run"
import { ClientConnection } from "../../../src/client/connection.ts"
import type { Transport } from "../../../src/client/contracts.ts"
import { FakeTimer, MemoryTransport } from "./transport.ts"

function setup(failure: { readonly kind: "ask" | "stop"; readonly error: Error }) {
  const memory = new MemoryTransport(), timer = new FakeTimer()
  let status = "connecting"
  const transport: Transport = { open: on => {
    const socket = memory.open(on)
    return { close: socket.close, send: text => {
      const message: unknown = JSON.parse(text)
      if (typeof message === "object" && message !== null && "kind" in message && message.kind === failure.kind) throw failure.error
      socket.send(text)
    } }
  } }
  const connection = new ClientConnection({ transport, timer, events: {
    ready: () => {}, lost: () => {}, status: value => { status = value },
  } })
  connection.start()
  return { connection, timer, peer: memory.peers[0]!, status: () => status }
}
const uncertain = (error: unknown): boolean => error instanceof CallError && error.code === "failed" && error.retry === "never"
  && typeof error.detail === "object" && error.detail !== null && "reason" in error.detail && error.detail.reason === "connection"

test("a transport failure during stop settles the cancelled flight and its neighbors, for every error class", async () => {
  for (const error of [new Error("transport failed"), new CallError("transport failed", "later")]) {
    const given = setup({ kind: "stop", error })
    try {
      const first = given.connection.ask("callFrom", {}, true), second = given.connection.ask("disable", {}, false)
      const firstFailed = assert.rejects(first.promise, uncertain), secondFailed = assert.rejects(second.promise, uncertain)
      assert.doesNotThrow(first.cancel)
      await Promise.all([firstFailed, secondFailed])
      assert.equal(given.status(), "connecting")
      assert.equal(given.peer.closes(), 1)
      assert.equal(given.timer.count(), 1)
      assert.doesNotThrow(first.cancel)
      assert.doesNotThrow(given.connection.close)
      assert.equal(given.timer.count(), 0)
      assert.equal(given.status(), "closed")
    } finally { given.connection.close() }
  }
})

test("a transport CallError during ask is connection uncertainty, not a local validation refusal", async () => {
  const given = setup({ kind: "ask", error: new CallError("too-large", "later") })
  try {
    const failed = given.connection.ask("disable", {}, false)
    await assert.rejects(failed.promise, uncertain)
    assert.equal(given.status(), "connecting")
    assert.equal(given.peer.closes(), 1)
  } finally { given.connection.close() }
})

test("local size refusal preserves the connection; ordinary cancellation settles once and preserves other work", async () => {
  // This independent control uses a transport which successfully sends stop.
  const memory = new MemoryTransport(), timer = new FakeTimer()
  let status = "connecting"
  const connection = new ClientConnection({ transport: memory, timer, events: { ready: () => {}, lost: () => {}, status: value => { status = value } } })
  connection.start()
  try {
    const cancelled = connection.ask("callFrom", {}, true), remaining = connection.ask("callFrom", {}, true)
    const oversized = connection.ask("callFrom", { input: "x".repeat(1_048_576) }, true)
    await assert.rejects(oversized.promise, error => error instanceof CallError && error.code === "too-large" && error.retry === "never")
    assert.equal(status, "open")
    const cancelledOnce = assert.rejects(cancelled.promise, error => error instanceof CallError && error.code === "cancelled" && error.retry === "later")
    cancelled.cancel(); cancelled.cancel()
    await cancelledOnce
    memory.peers[0]!.deliver({ kind: "answer", id: 2, value: "done" })
    assert.equal(await remaining.promise, "done")
    assert.equal(memory.peers[0]!.messages.filter(message => message.kind === "stop").length, 1)
    assert.equal(memory.peers[0]!.closes(), 0)
  } finally { connection.close() }
})

test("incoming text beyond the serialized byte limit closes the connection", async () => {
  for (const text of [`"${"a".repeat(1_048_576)}"`, `"${"é".repeat(524_288)}"`]) {
    const memory = new MemoryTransport(), timer = new FakeTimer()
    let status = "connecting"
    const connection = new ClientConnection({ transport: memory, timer, events: {
      ready: () => {}, lost: () => {}, status: value => { status = value },
    } })
    connection.start()
    try {
      memory.peers[0]!.raw(text)
      assert.equal(status, "closed")
      assert.equal(memory.peers[0]!.closes(), 1)
    } finally { connection.close() }
  }
})
