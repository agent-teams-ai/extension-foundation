import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect } from "effect"
import type { TopicObserver } from "../../../src/features/connections/application/ports/page.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import { harness, idlePage } from "./session-support.ts"

test("subscribe precedes read; signals coalesce and an invalidated first read is never delivered", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    let observer: TopicObserver | undefined
    let reads = 0
    let detached = false
    const page = {
      ...idlePage(),
      observe: (_topic: unknown, on: TopicObserver) => Effect.acquireRelease(Effect.sync(() => { observer = on }), () => Effect.sync(() => { detached = true })),
      read: () => Effect.gen(function* () {
        assert.notEqual(observer, undefined)
        reads += 1
        if (reads === 1) { yield* Deferred.succeed(entered, undefined); yield* Deferred.await(release); return "stale" }
        return "current"
      }),
    }
    const client = yield* harness(page)
    yield* client.hello
    client.receive({ kind: "watch", id: 1, topic: { part: "plugins" } })
    yield* Deferred.await(entered)
    for (let i = 0; i < 100; i += 1) observer?.changed()
    yield* Deferred.succeed(release, undefined)
    assert.deepEqual(yield* client.next, { kind: "value", id: 1, value: "current" })
    assert.equal(reads, 2)
    client.receive({ kind: "stop", id: 1 })
    yield* Effect.promise(client.connection.close)
    assert.equal(detached, true)
    observer?.value("late")
    assert.equal(client.sent.length, 2)
  })))
})

test("stop cancels an ask once, disconnect cancels another and no late reply or private error text escapes", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = yield* Deferred.make<void>()
    const cancelled = yield* Deferred.make<void>()
    const page = { ...idlePage(), ask: () => Effect.acquireRelease(Deferred.succeed(started, undefined), () => Deferred.succeed(cancelled, undefined)).pipe(Effect.andThen(Effect.never)) }
    const client = yield* harness(page)
    yield* client.hello
    client.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    yield* Deferred.await(started)
    client.receive({ kind: "stop", id: 1 })
    client.receive({ kind: "stop", id: 1 })
    yield* Deferred.await(cancelled)
    assert.equal(client.sent.length, 1)
    const nextStarted = yield* Deferred.make<void>()
    const nextCancelled = yield* Deferred.make<void>()
    const disconnected = yield* harness({ ...idlePage(), ask: () => Effect.acquireRelease(Deferred.succeed(nextStarted, undefined), () => Deferred.succeed(nextCancelled, undefined)).pipe(Effect.andThen(Effect.never)) })
    yield* disconnected.hello
    disconnected.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    yield* Deferred.await(nextStarted)
    yield* Effect.promise(disconnected.connection.close)
    yield* Deferred.await(nextCancelled)
    assert.equal(disconnected.sent.length, 1)
    const failed = yield* harness({ ...idlePage(), ask: () => Effect.die(new Error("SECRET /private/path")) })
    yield* failed.hello
    failed.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.deepEqual(yield* failed.next, { kind: "refused", id: 1, code: "failed", retry: "never" })
  })))
})

test("a throwing sender closes admission, detaches the watch and invalidates its owned references", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const detached = yield* Deferred.make<void>()
    let fail = false
    let cleared = false
    let effects = 0
    const client = yield* harness({ ...idlePage(),
      observe: () => Effect.acquireRelease(Effect.void, () => Deferred.succeed(detached, undefined)),
      clear: () => { cleared = true }, ask: () => Effect.sync(() => { effects += 1; return null }),
    }, () => { if (fail) throw new Error("private transport failure") })
    yield* client.hello
    fail = true
    client.receive({ kind: "watch", id: 1, topic: { part: "plugins" } })
    yield* Deferred.await(detached)
    client.receive({ kind: "ask", id: 2, command: "enable", args: { plugin: "a/b", revision: 1 } })
    yield* Effect.promise(client.connection.close)
    assert.equal(cleared, true)
    assert.equal(effects, 0)
    assert.equal(client.sent.length, 1)
    assert.deepEqual(client.reports, ["connection-send-failed"])
  })))
})

test("state revocation ends the watch immediately and closing prevents an old callback from reaching a new attachment", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let observer: TopicObserver | undefined
    const client = yield* harness({ ...idlePage(), observe: (_topic, on) => Effect.sync(() => { observer = on; on.value({ value: "allowed" }) }) })
    yield* client.hello
    client.receive({ kind: "watch", id: 1, topic: { part: "state", from: { reference: "source" }, state: "a/b/state" } })
    assert.equal((yield* client.next).kind, "value")
    observer?.refused(new HostError("denied", undefined, "private", "after-grant"))
    assert.deepEqual(yield* client.next, { kind: "refused", id: 1, code: "denied", retry: "after-grant" })
    observer?.value({ value: "secret" })
    yield* Effect.promise(client.connection.close)
    const next = yield* harness(idlePage())
    yield* next.hello
    observer?.value({ value: "older-connection" })
    assert.equal(next.sent.length, 1)
    assert.equal(client.sent.length, 3)
  })))
})
