import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import { harness, idlePage } from "./session-support.ts"

test("a bounded close refusal can observe the same late native cleanup without repeating its disposer", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const started = yield* Deferred.make<void>()
    const cleanupEntered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    let disposers = 0
    const client = yield* harness({ ...idlePage(), ask: () => Effect.acquireRelease(
      Deferred.succeed(started, undefined),
      () => Effect.gen(function* () {
        disposers += 1
        yield* Deferred.succeed(cleanupEntered, undefined)
        yield* Deferred.await(release)
      }),
    ).pipe(Effect.andThen(Effect.never)) })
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
    yield* Deferred.succeed(release, undefined)
    yield* Effect.promise(client.connection.close)
    assert.equal(disposers, 1)
    assert.equal(client.sent.length, 1)
  })).pipe(Effect.provide(TestClock.layer())))
})
