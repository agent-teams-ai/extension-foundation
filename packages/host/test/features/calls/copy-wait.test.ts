import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { neighbours, prepareFeature, request, Roots } from "./support.ts"

async function live<A, E>(fakes: ReturnType<typeof neighbours>, body: Effect.Effect<A, E, Roots>): Promise<A> {
  const prepared = await prepareFeature(fakes)
  if (prepared.status !== "prepared") throw new Error(JSON.stringify(prepared))
  return Effect.runPromise(body.pipe(Effect.provide(prepared.prepared.layer(Roots))))
}

test("after a wait, a changed plan or owner refuses before capture and authorization", async () => {
  let current = true
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<boolean>()
  const fakes = neighbours({ waitCurrent: () => current, wait: () => Effect.promise(() => { entered.resolve(); return release.promise }) })
  await live(fakes, Effect.flatMap(Roots, ({ feature }) => Effect.gen(function* () {
    const call = yield* Effect.forkChild(Effect.flip(feature.calls.call(request(undefined, { deadline: Date.now() + 10_000 }))), { startImmediately: true })
    yield* Effect.promise(() => entered.promise)
    assert.equal(fakes.seen.decided.length, 0)
    current = false
    release.resolve(true)
    assert.equal((yield* Fiber.join(call)).code, "unavailable")
    assert.equal(fakes.seen.decided.length, 0)
    assert.equal(fakes.seen.ran.length, 0)
  })))
})

test("authorization is evaluated after the wait, not inherited from before it", async () => {
  let allowed = true
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<boolean>()
  const fakes = neighbours({ wait: () => Effect.promise(() => { entered.resolve(); return release.promise }), decide: () => Effect.succeed(allowed ? "allowed" : "denied") })
  await live(fakes, Effect.flatMap(Roots, ({ feature }) => Effect.gen(function* () {
    const call = yield* Effect.forkChild(Effect.flip(feature.calls.call(request(undefined, { deadline: Date.now() + 10_000 }))), { startImmediately: true })
    yield* Effect.promise(() => entered.promise)
    allowed = false
    release.resolve(true)
    assert.equal((yield* Fiber.join(call)).code, "denied")
    assert.equal(fakes.seen.ran.length, 0)
  })))
})

test("interruption releases a pending pre-capture wait without dispatch", async () => {
  let released = false
  const entered = Promise.withResolvers<void>()
  const fakes = neighbours({ wait: () => Effect.sync(() => entered.resolve()).pipe(Effect.andThen(Effect.never), Effect.ensuring(Effect.sync(() => { released = true }))) })
  await live(fakes, Effect.flatMap(Roots, ({ feature }) => Effect.gen(function* () {
    const call = yield* Effect.forkChild(feature.calls.call(request(undefined, { deadline: Date.now() + 10_000 })), { startImmediately: true })
    yield* Effect.promise(() => entered.promise)
    yield* Fiber.interrupt(call)
    assert.equal(released, true)
    assert.equal(fakes.seen.ran.length, 0)
    assert.equal(fakes.seen.decided.length, 0)
  })))
})

test("the original deadline bounds a pending pre-capture wait", async () => {
  const fakes = neighbours({ wait: () => Effect.never })
  await live(fakes, Effect.flatMap(Roots, ({ feature }) => Effect.gen(function* () {
    const failure = yield* Effect.flip(feature.calls.call(request(undefined, { deadline: Date.now() + 30 })))
    assert.equal(failure.code, "timeout")
    assert.equal(fakes.seen.ran.length, 0)
    assert.equal(fakes.seen.decided.length, 0)
  })))
})
