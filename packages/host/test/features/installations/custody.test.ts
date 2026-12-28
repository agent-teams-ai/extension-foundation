import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }

test("owner acquisition budget includes the saturated admission turnstile", async () => {
  await withFeature(createMemoryStorage(), ({ custody }) => Effect.provide(Effect.gen(function* () {
    const release = yield* Deferred.make<void>()
    const full = yield* Deferred.make<void>()
    let admitted = 0
    let changed = 0
    // Launch on this test fiber: parallel traversal workers would retire their own forkChild holders.
    const writers = yield* Effect.forEach(Array.from({ length: 1024 }), () => Effect.forkChild(custody.share(key, Effect.gen(function* () {
      admitted += 1
      if (admitted === 1024) yield* Deferred.succeed(full, undefined)
      yield* Deferred.await(release)
    }))), { concurrency: 1 })
    assert.equal(writers.length, 1024)
    yield* Deferred.await(full)
    assert.equal(admitted, 1024, "all actual shared permits must be held before overflow and owner-change admission")
    const overflow = yield* Effect.forkChild(custody.share(key, Deferred.await(release)), { startImmediately: true })
    const mutation = yield* Effect.forkChild(Effect.flip(custody.change(key, Effect.sync(() => { changed += 1 }))), { startImmediately: true })
    yield* TestClock.adjust("10 seconds")
    const busy = yield* Fiber.join(mutation)
    assert.deepEqual(busy.cause, { code: "owner-busy", target: key.plugin })
    assert.equal(changed, 0)
    yield* Deferred.succeed(release, undefined)
    yield* Effect.forEach([...writers, overflow], fiber => Fiber.join(fiber), { discard: true })
    yield* custody.change(key, Effect.sync(() => { changed += 1 }))
    assert.equal(changed, 1)
  }), TestClock.layer()))
})
