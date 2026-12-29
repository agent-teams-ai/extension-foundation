import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Queue } from "effect"
import type { AssetDelivery } from "../../../src/features/connections/contracts/connections.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { AssetFrame, ServerMessage } from "../../../src/features/connections/contracts/messages.ts"
import { harness, idlePage } from "./session-support.ts"

const file = { packageDigest: `sha256:${"1".repeat(64)}`, path: "views/main.js", fileDigest: "sha256:1358f4ce65f0d1ed482d572e4eac6ea90d465c0ab878f477297474f8f23226c3", size: 600_000 }
const request = { kind: "asset", id: 1, from: { reference: "issued" }, view: 0, part: "web" }
const isFrame = (value: ServerMessage): value is AssetFrame => value.kind === "asset-frame"

test("stop before asset work starts emits a terminal cancellation", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const client = yield* harness(idlePage())
    yield* client.hello
    client.receive(request)
    client.receive({ kind: "stop", id: 1 })
    assert.deepEqual(yield* client.next, { kind: "asset-aborted", id: 1 })
  })))
})

test("overload rejects before any read or frame allocation", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let frames = 0
    const assets: AssetDelivery = {
      acquire: () => undefined,
      sendFrame: async () => { frames += 1 },
      onRetired: () => () => {},
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    yield* client.hello
    client.receive(request)
    const answer = yield* client.next
    assert.equal(answer.kind, "refused")
    if (answer.kind === "refused") { assert.equal(answer.code, "limited"); assert.equal(answer.retry, "later") }
    assert.equal(frames, 0)
  })))
})

test("an already retired transport refuses before reading and detaches its observer", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let reads = 0, closed = 0, detached = 0
    const assets: AssetDelivery = {
      acquire: () => ({ read: async () => { reads += 1; return new Uint8Array() }, close: async () => { closed += 1 } }),
      sendFrame: async () => { assert.fail("retired transport sent a frame") },
      onRetired: (listener) => { listener(); return () => { detached += 1 } },
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    yield* client.hello
    client.receive(request)
    assert.equal((yield* client.next).kind, "refused")
    yield* Effect.promise(client.connection.close)
    assert.equal(reads, 0)
    assert.equal(closed, 1)
    assert.equal(detached, 1)
  })))
})

test("an admitted asset sends ordered frames only after each acknowledgement", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const output = yield* Queue.unbounded<ServerMessage>()
    let closed = 0
    const assets: AssetDelivery = {
      acquire: (size) => size === file.size ? { read: async () => new Uint8Array(size), close: async () => { closed += 1 } } : undefined,
      sendFrame: async (text) => { Queue.offerUnsafe(output, JSON.parse(text) as ServerMessage) },
      onRetired: () => () => {},
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    yield* client.hello
    client.receive(request)
    const first = yield* Queue.take(output)
    assert.ok(isFrame(first))
    assert.equal(first.offset, 0)
    assert.equal(first.total, file.size)
    client.receive({ kind: "asset-ack", id: 1, offset: first.offset })
    const second = yield* Queue.take(output)
    assert.ok(isFrame(second))
    assert.equal(second.offset, 512 * 1024)
    client.receive({ kind: "asset-ack", id: 1, offset: second.offset })
    assert.deepEqual(yield* Queue.take(output), { kind: "asset-complete", id: 1 })
    yield* Effect.promise(client.connection.close)
    assert.equal(closed, 1)
  })))
})

test("an acknowledgement during the actual send is accepted", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const output = yield* Queue.unbounded<ServerMessage>()
    let receive: ((message: object) => void) | undefined
    const assets: AssetDelivery = {
      acquire: (size) => ({ read: async () => new Uint8Array(size), close: async () => {} }),
      sendFrame: async (text) => {
        const frame = JSON.parse(text) as ServerMessage
        Queue.offerUnsafe(output, frame)
        if (isFrame(frame)) receive?.({ kind: "asset-ack", id: frame.id, offset: frame.offset })
      },
      onRetired: () => () => {},
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    receive = client.receive
    yield* client.hello
    client.receive(request)
    assert.ok(isFrame(yield* Queue.take(output)))
    assert.ok(isFrame(yield* Queue.take(output)))
    assert.deepEqual(yield* Queue.take(output), { kind: "asset-complete", id: 1 })
  })))
})

test("revocation after a frame prevents the next frame and releases custody", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const output = yield* Queue.unbounded<ServerMessage>()
    let current = true
    let closed = 0
    const assets: AssetDelivery = {
      acquire: (size) => ({ read: async () => new Uint8Array(size), close: async () => { closed += 1 } }),
      sendFrame: async (text) => { Queue.offerUnsafe(output, JSON.parse(text) as ServerMessage) },
      onRetired: () => () => {},
    }
    const page = { ...idlePage(), assetFile: () => current ? Effect.succeed(file) : Effect.fail(new HostError("unavailable")) }
    const client = yield* harness(page, () => {}, assets)
    yield* client.hello
    client.receive(request)
    const first = yield* Queue.take(output)
    assert.ok(isFrame(first))
    current = false
    client.receive({ kind: "asset-ack", id: 1, offset: 0 })
    const refused = yield* client.next
    assert.equal(refused.kind, "refused")
    yield* Effect.promise(client.connection.close)
    assert.equal(closed, 1)
  })))
})

test("stop retains a dispatched frame until its late acknowledgement", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const output = yield* Queue.unbounded<ServerMessage>()
    let closed = 0
    const assets: AssetDelivery = {
      acquire: (size) => ({ read: async () => new Uint8Array(size), close: async () => { closed += 1 } }),
      sendFrame: async (text) => { Queue.offerUnsafe(output, JSON.parse(text) as ServerMessage) },
      onRetired: () => () => {},
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    yield* client.hello
    client.receive(request)
    const frame = yield* Queue.take(output)
    assert.ok(isFrame(frame))
    client.receive({ kind: "stop", id: 1 })
    assert.equal(closed, 0)
    client.receive({ kind: "asset-ack", id: 1, offset: frame.offset })
    assert.deepEqual(yield* client.next, { kind: "asset-aborted", id: 1 })
    assert.equal(closed, 1)
  })))
})

test("proved transport retirement can settle a stopped frame without an acknowledgement", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const output = yield* Queue.unbounded<ServerMessage>()
    const retirement: { listener?: () => void } = {}
    let closed = 0
    const assets: AssetDelivery = {
      acquire: (size) => ({ read: async () => new Uint8Array(size), close: async () => { closed += 1 } }),
      sendFrame: async (text) => { Queue.offerUnsafe(output, JSON.parse(text) as ServerMessage) },
      onRetired: (listener) => { retirement.listener = listener; return () => { delete retirement.listener } },
    }
    const client = yield* harness({ ...idlePage(), assetFile: () => Effect.succeed(file) }, () => {}, assets)
    yield* client.hello
    client.receive(request)
    assert.ok(isFrame(yield* Queue.take(output)))
    client.receive({ kind: "stop", id: 1 })
    assert.equal(closed, 0)
    assert.ok(retirement.listener)
    retirement.listener()
    assert.deepEqual(yield* client.next, { kind: "asset-aborted", id: 1 })
    assert.equal(closed, 1)
  })))
})
