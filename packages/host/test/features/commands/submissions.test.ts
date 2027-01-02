import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { submissionsIn } from "../../../src/features/commands/composition/submissions.ts"

test("leaving a submission observer retains actual work in the original commands scope", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scope = yield* Effect.scope
    const owner = submissionsIn(scope)
    const entered = yield* Deferred.make<void>(), release = yield* Deferred.make<void>()
    let finished = false
    const actual = yield* owner.start(Effect.andThen(Deferred.succeed(entered, undefined), Deferred.await(release)).pipe(
      Effect.tap(() => Effect.sync(() => { finished = true }))))
    const observer = yield* Effect.forkChild(Fiber.await(actual))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(observer)
    assert.equal(owner.pending(), 1)
    assert.equal(finished, false)
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(actual)
    assert.equal(finished, true)
    assert.equal(owner.pending(), 0)
  })))
})


test("the same live operation rejoins its exact entry and only its canonical acceptance creates a pending witness", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const owner = submissionsIn(yield* Effect.scope), release = yield* Deferred.make<void>()
    const by = { kind: "person", id: "ann" } as const
    const intent = { key: { area: "work", plugin: "a/plugin" }, operation: "original", by, installationId: "life", action: "install", choice: "fresh" } as const
    const first = yield* owner.submit(intent, () => Deferred.await(release).pipe(Effect.as({ operation: "original", status: "pending", action: "install", stage: "accepted" } as const)))
    assert.equal(first.accepted.known(), false)
    assert.equal(first.accepted.settled(), false)
    assert.throws(() => first.accepted.record({ installationId: "life", binding: { ...intent, by: { kind: "person", id: "bob" }, acceptedAt: 0, expiresAt: 10 } }))
    assert.equal(first.accepted.known(), false)
    first.accepted.record({ installationId: "life", binding: { ...intent, acceptedAt: 0, expiresAt: 10 } })
    const same = yield* owner.submit(intent, () => Effect.die("must not start another task"))
    assert.equal(same.fiber, first.fiber)
    assert.equal(same.accepted.known(), true)
    assert.equal(owner.pending(), 1)
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(first.fiber)
    assert.equal(owner.pending(), 0)
    assert.equal(first.accepted.settled(), true)
  })))
})
