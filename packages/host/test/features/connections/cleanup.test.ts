import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Queue, Scope } from "effect"
import { TestClock } from "effect/testing"
import { harness, idlePage } from "./session-support.ts"

test("a bounded close refusal can observe the same late native cleanup without repeating its disposer", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = yield* Deferred.make<void>()
    const cleanupEntered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    let disposers = 0, parents = 0
    const client = yield* harness({ ...idlePage(), ask: () => Effect.acquireRelease(
      Deferred.succeed(started, undefined),
      () => Effect.gen(function* () {
        disposers += 1
        yield* Deferred.succeed(cleanupEntered, undefined)
        yield* Deferred.await(release)
      }),
    ).pipe(Effect.andThen(Effect.never)) })
    yield* Scope.addFinalizer(client.connection.scope, Effect.sync(() => { parents += 1 }))
    yield* client.hello
    client.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    yield* Deferred.await(started)
    const first = client.connection.close()
    assert.equal(client.connection.close(), first)
    const refused = first.then(() => false, () => true)
    yield* Deferred.await(cleanupEntered)
    yield* TestClock.adjust("1 second")
    assert.equal(yield* Effect.promise(() => refused), true)
    assert.equal(disposers, 1)
    assert.equal(parents, 0)
    yield* Deferred.succeed(release, undefined)
    yield* Effect.promise(client.connection.close)
    assert.equal(disposers, 1)
    assert.equal(parents, 1)
    assert.equal(client.sent.length, 1)
  })).pipe(Effect.provide(TestClock.layer())))
})

test("stopping one request closes only its scope and leaves the connection sibling live", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = yield* Queue.unbounded<number>()
    const stopped = yield* Queue.unbounded<number>()
    let next = 0, parent = 0
    const client = yield* harness({ ...idlePage(), ask: () => Effect.acquireRelease(
      Effect.sync(() => { const id = ++next; Queue.offerUnsafe(started, id); return id }),
      (id) => Effect.sync(() => { Queue.offerUnsafe(stopped, id) }),
    ).pipe(Effect.andThen(Effect.never)) })
    yield* Scope.addFinalizer(client.connection.scope, Effect.sync(() => { parent += 1 }))
    yield* client.hello
    client.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.equal(yield* Queue.take(started), 1)
    client.receive({ kind: "ask", id: 2, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.equal(yield* Queue.take(started), 2)
    client.receive({ kind: "stop", id: 1 })
    assert.equal(yield* Queue.take(stopped), 1)
    assert.equal(parent, 0)
    assert.equal(Queue.sizeUnsafe(stopped), 0)
    yield* Effect.promise(client.connection.close)
    assert.equal(yield* Queue.take(stopped), 2)
    assert.equal(parent, 1)
    assert.equal(Queue.sizeUnsafe(stopped), 0)
  })))
})
