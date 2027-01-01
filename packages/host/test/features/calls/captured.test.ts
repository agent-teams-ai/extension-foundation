import assert from "node:assert/strict"
import test from "node:test"
import { Cause, Deferred, Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { capability, neighbours, operation, request, withCalls } from "./support.ts"

test("a source revoked while access waits cannot enter the protected capability", async () => {
  const entered = Deferred.makeUnsafe<void>()
  const resume = Deferred.makeUnsafe<void>()
  let current = true
  const dependencies = neighbours({ decide: () => Deferred.succeed(entered, void 0).pipe(Effect.andThen(Deferred.await(resume)), Effect.as("allowed" as const)) })
  await withCalls(dependencies, (calls) => Effect.scoped(Effect.gen(function* () {
    const captured = yield* calls.capture(request(capability), { current: () => current })
    const running = yield* Effect.forkChild(Effect.flip(captured.call))
    yield* Deferred.await(entered)
    current = false
    yield* Deferred.succeed(resume, void 0)
    assert.equal((yield* Fiber.join(running)).code, "unavailable")
    assert.deepEqual(dependencies.seen.answered, [])
  })))
})

test("a capture releases on a refusal and cancellation; a replacement is never invoked", async () => {
  let released = 0
  let ran = 0
  const entered = Deferred.makeUnsafe<void>()
  const base = neighbours({ decide: () => Deferred.succeed(entered, void 0).pipe(Effect.andThen(Effect.never)) })
  const capturedActions = { ...base.actions, capture: () => ({ shape: { input: "{}", output: "{}" }, current: () => true, run: () => Effect.sync(() => { ran += 1; return 1 }), release: Effect.sync(() => { released += 1 }) }) }
  await withCalls({ ...base, actions: capturedActions }, (calls) => Effect.gen(function* () {
    const running = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
      const captured = yield* calls.capture(request(operation), { current: () => true })
      return yield* captured.call
    })))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(running)
    assert.equal(released, 1)
    assert.equal(ran, 0)
  }))
  const denied = neighbours({ decide: () => Effect.succeed("denied") })
  await withCalls({ ...denied, actions: capturedActions }, (calls) => Effect.scoped(Effect.gen(function* () {
    const captured = yield* calls.capture(request(operation), { current: () => true })
    assert.equal((yield* Effect.flip(captured.call)).code, "denied")
  })))
  assert.equal(released, 2)
  assert.equal(ran, 0)
})


test("physical capture precedes root opening and its dispatch deadline includes the wait", async () => {
  const entered = Deferred.makeUnsafe<void>()
  const resume = Deferred.makeUnsafe<void>()
  let captured = false
  let released = 0
  let ran = 0
  const base = neighbours({ rootOpening: () => Effect.gen(function* () {
    assert.equal(captured, true)
    yield* Deferred.succeed(entered, undefined)
    yield* Deferred.await(resume)
  }) })
  const actions = { ...base.actions, capture: () => {
    captured = true
    return { shape: { input: "{}", output: "{}" }, current: () => true, release: Effect.sync(() => { released += 1 }),
      run: () => Effect.sync(() => { ran += 1; return 1 }) }
  } }
  await withCalls({ ...base, actions }, (calls) => Effect.gen(function* () {
    const running = yield* Effect.forkChild(Effect.flip(calls.call(request(operation, { deadline: 10 }))))
    yield* Deferred.await(entered)
    yield* TestClock.adjust(11)
    yield* Deferred.succeed(resume, undefined)
    assert.equal((yield* Fiber.join(running)).code, "timeout")
    assert.equal(released, 1)
    assert.equal(ran, 0)
  }))
})

test("a nested call retains its exact proof before capture and never opens by root string", async () => {
  let held = 0
  let captures = 0
  const identity = {}
  interface Lease { readonly identity: object; readonly retain: () => Lease; readonly release: () => void }
  const lease = (): Lease => {
    held += 1
    let released = false
    return { identity, retain: () => { assert.equal(released, false); return lease() },
      release: () => { if (!released) { released = true; held -= 1 } } }
  }
  const parent = lease()
  const base = neighbours({ rootOpening: () => Effect.die("nested root lookup") })
  const actions = { ...base.actions, capture: (_request: Parameters<typeof base.actions.capture>[0], options?: Parameters<typeof base.actions.capture>[1]) => {
    assert.equal(held, 2)
    assert.equal(options?.lifetime?.identity, identity)
    captures += 1
    return { shape: { input: "{}", output: "{}" }, current: () => true, release: Effect.void,
      run: (_request: Parameters<typeof base.actions.run>[0], actual: Lease) => {
        assert.equal(actual.identity, identity)
        return Effect.succeed(1)
      } }
  } }
  await withCalls({ ...base, actions }, (calls) => Effect.gen(function* () {
    assert.equal(yield* calls.callNested(request(operation), parent), 1)
    assert.equal(held, 1)
    parent.release()
    assert.equal((yield* Effect.flip(calls.callNested(request(operation), parent))).code, "unavailable")
    assert.equal(captures, 1)
    assert.equal(held, 0)
  }))
})

test("a typed app call cannot use its captured generation after replacement", async () => {
  const entered = Deferred.makeUnsafe<void>()
  const resume = Deferred.makeUnsafe<void>()
  let current = true
  let ran = false
  let released = false
  const base = neighbours({ rootOpening: () => Effect.gen(function* () {
    yield* Deferred.succeed(entered, undefined)
    yield* Deferred.await(resume)
  }) })
  const expected = { input: '{"properties":{"text":{"type":"string"}},"required":["text"],"type":"object"}', output: '{"type":"integer"}' }
  const actions = { ...base.actions, capture: () => ({ shape: expected, current: () => current,
    run: () => Effect.sync(() => { ran = true; return 1 }), release: Effect.sync(() => { released = true }) }) }
  await withCalls({ ...base, actions }, (calls) => Effect.gen(function* () {
    const running = yield* Effect.forkChild(Effect.flip(calls.call(request(operation), expected)))
    yield* Deferred.await(entered)
    current = false
    yield* Deferred.succeed(resume, undefined)
    assert.equal((yield* Fiber.join(running)).code, "unavailable")
    assert.equal(ran, false)
    assert.equal(released, true)
  }))
})

test("view calls explicitly reject collection until their publication boundary is supported", async () => {
  const base = neighbours({ effect: "read" })
  const actions = { ...base.actions, capture: () => ({ shape: { input: "{}", output: "{}" }, current: () => true, finalize: (value: import("@extension-foundation/core").Json) => value,
    run: () => Effect.succeed(1), release: Effect.void }) }
  await withCalls({ ...base, actions }, (calls) => Effect.scoped(Effect.gen(function* () {
    const error = yield* Effect.flip(calls.capture(request(operation), { current: () => true }))
    assert.equal(error.code, "unsupported")
    assert.deepEqual(error.detail, { reason: "collect-route" })
    assert.equal(yield* calls.call(request(operation)), 1)
  })))
})

test("an ordinary accepted call keeps its answer after its captured generation retires", async () => {
  const base = neighbours({ effect: "read" })
  let current = true
  const actions = { ...base.actions, prepareWait: () => undefined, capture: () => ({ shape: { input: "{}", output: "{}" }, current: () => current,
    run: () => Effect.sync(() => { current = false; return 1 }), release: Effect.void }) }
  await withCalls({ ...base, actions }, (calls) => Effect.gen(function* () {
    assert.equal(yield* calls.call(request(operation)), 1)
  }))
})

test("collection publication holds its existing root lease through the post-scope sweep", async () => {
  let retired = false
  const base = neighbours({ effect: "read", onRootRetired: () => { retired = true } })
  const actions = { ...base.actions, prepareWait: () => undefined, capture: () => ({ shape: { input: "{}", output: "{}" }, current: () => true,
    finalize: (value: import("@extension-foundation/core").Json) => retired ? 0 : value,
    run: () => Effect.succeed(1), release: Effect.void }) }
  await withCalls({ ...base, actions }, (calls) => Effect.gen(function* () {
    assert.equal(yield* calls.call(request(operation)), 1)
    assert.equal(retired, true, "the retained publication lease was released")
  }))
})


test("a throwing settlement observer releases its root lease and permits the next capture", async () => {
  let retired = 0
  const expected = new Error("observer-failed")
  const dependencies = neighbours({ effect: "read", onRootRetired: () => { retired += 1 } })
  await withCalls(dependencies, (calls) => Effect.gen(function* () {
    const failed = yield* Effect.scoped(Effect.exit(calls.capture(request(capability), {
      current: () => true, observeSettlement: () => { throw expected },
    })))
    assert.ok(Exit.isFailure(failed))
    assert.equal(Cause.squash(failed.cause), expected)
    assert.equal(retired, 1)
    assert.deepEqual(dependencies.seen.answered, [])
    yield* Effect.scoped(Effect.gen(function* () {
      const again = yield* calls.capture(request(capability), { current: () => true })
      yield* again.call
    }))
    assert.equal(retired, 2)
  }))
})


test("interruption during root acquisition observes and releases the acquired lease", { timeout: 10000 }, async () => {
  const entered = Deferred.makeUnsafe<void>(), resume = Deferred.makeUnsafe<void>()
  let first = true, retired = 0
  let settlement: Promise<void> | undefined
  const dependencies = neighbours({ effect: "read", onRootRetired: () => { retired += 1 }, rootOpening: () => Effect.suspend(() => {
    if (!first) {return Effect.void}
    first = false
    return Deferred.succeed(entered, undefined).pipe(Effect.andThen(Deferred.await(resume)))
  }) })
  await withCalls(dependencies, (calls) => Effect.gen(function* () {
    const flight = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
      const captured = yield* calls.capture(request(capability), { current: () => true, observeSettlement: (done) => { settlement = done } })
      return yield* captured.call
    })))
    yield* Deferred.await(entered)
    const interrupt = yield* Effect.forkChild(Fiber.interrupt(flight))
    yield* Effect.yieldNow
    assert.equal(retired, 0)
    yield* Deferred.succeed(resume, undefined)
    yield* Fiber.join(interrupt)
    assert.equal(retired, 1)
    assert.ok(settlement)
    yield* Effect.promise(() => settlement!)
    assert.deepEqual(dependencies.seen.answered, [])
    yield* Effect.scoped(Effect.gen(function* () {
      const again = yield* calls.capture(request(capability), { current: () => true })
      yield* again.call
    }))
    assert.equal(retired, 2)
  }).pipe(Effect.ensuring(Deferred.succeed(resume, undefined).pipe(Effect.asVoid))))
})
