import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core/run"
import { createPluginClient } from "../../../src/client/index.ts"
import { FakeTimer, MemoryTransport } from "./transport.ts"
import type { ClientError } from "../../../src/client/index.ts"

test("fixed client close while resource setup settles revokes transport and callbacks immediately", () => {
  const transport = new MemoryTransport(), timer = new FakeTimer(), errors: ClientError[] = []
  const client = createPluginClient({ transport, timer, reportError: error => { errors.push(error) } })
  client.plugins.watch(() => assert.fail("closed subscriber"))
  client.close(); client.close()
  assert.equal(client.status.read(), "closed")
  assert.equal(timer.count(), 0)
  for (const peer of transport.peers) {
    assert.equal(peer.closes(), 1)
    peer.deliver({ kind: "ready" })
    peer.disconnect()
  }
  assert.equal(client.plugins.read(), undefined)
  assert.equal(timer.count(), 0)
  assert.deepEqual(errors, [])
})

test("a failing transport constructor leaves no retry or admission after client close", () => {
  const timer = new FakeTimer()
  let attempts = 0
  const client = createPluginClient({ timer, transport: { open: () => { attempts++; throw new Error("open failed") } } })
  assert.equal(client.status.read(), "connecting")
  assert.equal(attempts, 1)
  assert.equal(timer.count(), 1)
  client.close()
  timer.advance(100_000)
  assert.equal(client.status.read(), "closed")
  assert.equal(timer.count(), 0)
  assert.equal(attempts, 1)
})

test("a throwing transport close retains native cleanup debt until an explicit close retry succeeds", async () => {
  const memory = new MemoryTransport(), timer = new FakeTimer(), failures: ClientError[] = []
  const debt = Promise.withResolvers<void>(), released = Promise.withResolvers<void>()
  let closes = 0
  const client = createPluginClient({ timer, reportError: error => {
    failures.push(error)
    if (error.subscription === "client/cleanup") debt.resolve()
  }, transport: { open: on => {
    const socket = memory.open(on)
    return { send: socket.send, close: () => {
      closes++
      if (closes <= 2) throw new Error("private adapter detail")
      socket.close(); released.resolve()
    } }
  } } })
  client.close()
  assert.ok(failures.some(error => error.subscription === "client/transport-close"), "a throwing close must be reported immediately")
  await debt.promise
  assert.equal(client.status.read(), "closed")
  assert.equal(closes, 2)
  assert.equal(timer.count(), 0)
  const failure = failures.find(error => error.subscription === "client/transport-close")!.cause
  assert.ok(failure instanceof CallError)
  assert.equal(failure.code, "transport-close-failed")
  assert.equal(failure.detail, undefined)
  assert.equal(failure.message.includes("private adapter detail"), false)
  const cleanup = failures.find(error => error.subscription === "client/cleanup")!.cause
  assert.ok(typeof cleanup === "object" && cleanup !== null && "complete" in cleanup && cleanup.complete === false)
  // The same GM scope retries its retained entry. There is no background retry loop.
  client.close()
  await released.promise
  assert.equal(closes, 3)
  assert.equal(memory.peers[0]!.closes(), 1)
  timer.advance(100_000)
  assert.equal(memory.peers.length, 1)
  assert.equal(closes, 3)
})

test("a failed close on connection loss stops reconnect and keeps a recoverable cleanup obligation", async () => {
  const memory = new MemoryTransport(), timer = new FakeTimer(), opened = memory.opened()
  const failures: ClientError[] = [], released = Promise.withResolvers<void>()
  let fail = true, closes = 0
  const client = createPluginClient({ timer, reportError: error => { failures.push(error) }, transport: { open: on => {
    const socket = memory.open(on)
    return { send: socket.send, close: () => {
      closes++
      if (fail) throw new Error("cannot close")
      socket.close(); released.resolve()
    } }
  } } })
  const peer = await opened
  peer.disconnect()
  assert.equal(client.status.read(), "closed")
  assert.equal(closes, 1)
  timer.advance(100_000)
  assert.equal(memory.peers.length, 1)
  assert.equal(timer.count(), 0)
  assert.equal(failures[0]!.subscription, "client/transport-close")
  fail = false
  client.close()
  await released.promise
  assert.equal(closes, 2)
})
