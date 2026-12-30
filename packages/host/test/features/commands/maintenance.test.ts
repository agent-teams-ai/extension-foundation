import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { maintenanceIn } from "../../../src/features/commands/composition/maintenance.ts"
import { submissionsIn } from "../../../src/features/commands/composition/submissions.ts"

test("zero-plugin area has exactly one open pass, spaced daily passes and no work after close", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scope = yield* Effect.scope, submissions = submissionsIn(scope)
    let opened = true, passes = 0
    const pass = Effect.sync(() => { passes += 1 })
    const maintenance = maintenanceIn(scope, submissions, { current: () => opened, daily: () => pass })
    yield* maintenance.opened(pass)
    assert.equal(passes, 1)
    yield* TestClock.adjust("23 hours")
    assert.equal(passes, 1)
    yield* TestClock.adjust("1 hour")
    assert.equal(passes, 2)
    yield* TestClock.adjust("1 day")
    assert.equal(passes, 3)
    opened = false
    yield* maintenance.close
    yield* TestClock.adjust("2 days")
    assert.equal(passes, 3)
    assert.equal(submissions.pending(), 0)
  })).pipe(Effect.provide(TestClock.layer())))
})

test("close cancels the timer observer while retaining an already started physical maintenance pass", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const scope = yield* Effect.scope, submissions = submissionsIn(scope)
    const entered = yield* Deferred.make<void>(), release = yield* Deferred.make<void>()
    let open = true, finished = false
    const work = Effect.andThen(Deferred.succeed(entered, undefined), Deferred.await(release)).pipe(
      Effect.tap(() => Effect.sync(() => { finished = true })))
    const maintenance = maintenanceIn(scope, submissions, { current: () => open, daily: () => work })
    yield* maintenance.opened(Effect.void)
    const elapsed = yield* Effect.forkChild(TestClock.adjust("1 day"))
    yield* Deferred.await(entered)
    open = false
    yield* maintenance.close
    assert.equal(submissions.pending(), 1)
    assert.equal(finished, false)
    yield* Deferred.succeed(release, undefined)
    yield* Fiber.join(elapsed)
    yield* Effect.yieldNow
    assert.equal(finished, true)
    assert.equal(submissions.pending(), 0)
  })).pipe(Effect.provide(TestClock.layer())))
})
