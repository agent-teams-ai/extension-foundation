import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Queue } from "effect"
import { FRAME_LIMIT } from "../../../src/features/connections/domain/messages.ts"
import { harness, idlePage } from "./session-support.ts"
import { sourceReferences } from "../../../src/features/connections/composition/sources.ts"

test("watch and ask limits refuse before allocating work and oversized replies are complete refusals", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const client = yield* harness({ ...idlePage(), read: () => Effect.never, ask: () => Effect.never })
    yield* client.hello
    for (let id = 1; id <= 1001; id += 1) client.receive({ kind: "watch", id, topic: { part: "plugins" } })
    assert.deepEqual(yield* client.next, { kind: "refused", id: 1001, code: "limited", retry: "later" })
    for (let id = 1002; id <= 1102; id += 1) client.receive({ kind: "ask", id, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.deepEqual(yield* client.next, { kind: "refused", id: 1102, code: "limited", retry: "later" })
    yield* Effect.promise(client.connection.close)
    const huge = yield* harness({ ...idlePage(), read: () => Effect.succeed("x".repeat(FRAME_LIMIT)) })
    yield* huge.hello
    huge.receive({ kind: "watch", id: 1, topic: { part: "plugins" } })
    assert.deepEqual(yield* huge.next, { kind: "refused", id: 1, code: "too-large", retry: "never" })
  })))
})

test("ask then stop cannot release capacity while its finalizer is still running", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = yield* Queue.unbounded<void>()
    const release = yield* Deferred.make<void>()
    let acquired = 0
    let cleaned = 0
    const ask = () => Effect.acquireRelease(
      Effect.sync(() => { acquired += 1; Queue.offerUnsafe(started, undefined) }),
      () => Effect.andThen(Deferred.await(release), Effect.sync(() => { cleaned += 1 })),
    ).pipe(Effect.andThen(Effect.never))
    const client = yield* harness({ ...idlePage(), ask })
    yield* client.hello
    for (let id = 1; id <= 100; id += 1) {
      client.receive({ kind: "ask", id, command: "enable", args: { plugin: "a/b", revision: 1 } })
      yield* Queue.take(started)
      client.receive({ kind: "stop", id })
    }
    try {
      client.receive({ kind: "ask", id: 101, command: "enable", args: { plugin: "a/b", revision: 1 } })
      assert.deepEqual(client.sent.at(-1), { kind: "refused", id: 101, code: "limited", retry: "later" })
      assert.equal(acquired, 100)
      assert.equal(cleaned, 0)
    } finally { yield* Deferred.succeed(release, undefined) }
    yield* Effect.promise(client.connection.close)
    assert.equal(cleaned, 100)
    assert.equal(client.sent.length, 2)
  })))
})

test("more than a thousand sequential empty-place watches refuse the new observation", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const sources = sourceReferences()
    let reads = 0
    const client = yield* harness({ ...idlePage(), clear: sources.clear,
      read: (topic) => Effect.sync(() => {
        assert.equal(topic.part, "place")
        if (topic.part !== "place") throw new Error("unexpected topic")
        reads += 1
        sources.project(topic.place, [])
        return []
      }),
    })
    yield* client.hello
    for (let id = 1; id <= 1000; id += 1) {
      client.receive({ kind: "watch", id, topic: { part: "place", place: `empty-${id}` } })
      assert.deepEqual(yield* client.next, { kind: "value", id, value: [] })
      client.receive({ kind: "stop", id })
    }
    client.receive({ kind: "watch", id: 1001, topic: { part: "place", place: "empty-1001" } })
    assert.deepEqual(yield* client.next, { kind: "refused", id: 1001, code: "limited", retry: "later" })
    assert.equal(reads, 1001)
  })))
})
