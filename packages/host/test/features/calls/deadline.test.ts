import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { capability, neighbours, operation, request, withCalls } from "./support.ts"
import { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"

/** A capability that answers only when the test says so, and counts how often its signal fires. */
const held = () => {
  const entered = Promise.withResolvers<void>()
  const answer = Promise.withResolvers<Json>()
  let fired = 0
  return {
    answer,
    entered: Effect.promise(() => entered.promise),
    fired: () => fired,
    run: (_input: Json, signal: AbortSignal): Promise<Json> => {
      signal.addEventListener("abort", () => {
        fired += 1
      })
      entered.resolve()
      return answer.promise
    },
  }
}

/** An operation that writes its state when released, and records an interruption. */
const work = () => {
  const entered = Effect.runSync(Deferred.make<void>())
  const release = Effect.runSync(Deferred.make<void>())
  const state: Json[] = []
  let interrupted = 0
  const run = Effect.gen(function* () {
    yield* Deferred.succeed(entered, undefined)
    yield* Deferred.await(release)
    state.push("written")
    return 1
  }).pipe(Effect.onInterrupt(() => Effect.sync(() => {
    interrupted += 1
  })))
  return { entered, release, state, interrupted: () => interrupted, run: () => run }
}

for (const late of ["answer", "error"] as const) {
  test(`a capability past its deadline: the signal fires once and a late ${late} is dropped`, async () => {
    const slow = held()
    const failure = await withCalls(neighbours({ answer: slow.run }), (calls) =>
      Effect.gen(function* () {
        const caller = yield* Effect.forkChild(Effect.flip(calls.call(request(capability))))
        yield* slow.entered
        yield* TestClock.adjust(10_000)
        const refused = yield* Fiber.join(caller)
        yield* TestClock.adjust(1_000)
        if (late === "answer") {
          slow.answer.resolve(1)
        } else {
          slow.answer.reject(new Error("late"))
        }
        return refused
      }))
    assert.deepEqual([failure.code, failure.retry, slow.fired()], ["timeout", "later", 1])
  })
}

test("interrupting the caller fires the signal of the capability once", async () => {
  const slow = held()
  await withCalls(neighbours({ answer: slow.run }), (calls) =>
    Effect.gen(function* () {
      const caller = yield* Effect.forkChild(calls.call(request(capability)))
      yield* slow.entered
      yield* Fiber.interrupt(caller)
    }))
  assert.equal(slow.fired(), 1)
})

test("an ordinary operation gets the deadline of its cause and no timer of calls", async () => {
  const task = work()
  const fakes = neighbours({ run: task.run })
  const answer = await withCalls(fakes, (calls) =>
    Effect.gen(function* () {
      const caller = yield* Effect.forkChild(calls.call(request()))
      yield* Deferred.await(task.entered)
      yield* TestClock.adjust(11_000)
      yield* Deferred.succeed(task.release, undefined)
      return yield* Fiber.join(caller)
    }))
  assert.equal(answer, 1)
  assert.equal(fakes.seen.ran[0]?.cause.deadline, 10_000)
})

test("a nested call has only the time its cause has left", async () => {
  const slow = held()
  const code = await withCalls(neighbours({ answer: slow.run }), (calls) =>
    Effect.gen(function* () {
      yield* TestClock.adjust(8_000)
      const caller = yield* Effect.forkChild(Effect.flip(calls.call(request(capability, { depth: 1 }))))
      yield* slow.entered
      yield* TestClock.adjust(1_999)
      assert.equal(slow.fired(), 0)
      yield* TestClock.adjust(1)
      return (yield* Fiber.join(caller)).code
    }))
  assert.equal(code, "timeout")
})

test("a long operation goes on after its caller has left, with its own deadline", async () => {
  for (const leave of ["deadline", "interrupt"] as const) {
    const task = work()
    const fakes = neighbours({ long: true, run: task.run })
    await withCalls(fakes, (calls) =>
      Effect.gen(function* () {
        const caller = yield* Effect.forkChild(Effect.flip(calls.call(request())))
        yield* Deferred.await(task.entered)
        if (leave === "deadline") {
          yield* TestClock.adjust(10_000)
          const failure = yield* Fiber.join(caller)
          assert.deepEqual([failure.code, failure.retry], ["timeout", "later"])
        } else {
          yield* Fiber.interrupt(caller)
        }
        assert.deepEqual(task.state, [])
        yield* Deferred.succeed(task.release, undefined)
        yield* TestClock.adjust(0)
        assert.deepEqual(task.state, ["written"])
      }))
    assert.equal(task.interrupted(), 0)
    assert.equal(fakes.seen.decided[0]?.cause.deadline, 10_000)
    assert.equal(fakes.seen.ran[0]?.cause.deadline, 300_000)
  }
})

test("closing the Host stops long work", async () => {
  const task = work()
  await withCalls(neighbours({ long: true, run: task.run }), (calls) =>
    Effect.gen(function* () {
      const caller = yield* Effect.forkChild(calls.call(request()))
      yield* Deferred.await(task.entered)
      yield* Fiber.interrupt(caller)
      assert.equal(task.interrupted(), 0)
    }))
  assert.equal(task.interrupted(), 1)
  assert.deepEqual(task.state, [])
})

test("a long operation answers a caller who stays, and its refusal reaches them", async () => {
  const answered = await withCalls(neighbours({ long: true }), (calls) => calls.call(request()))
  assert.equal(answered, 1)
  const refused = new CallFailed({ code: "limited", retry: "later" })
  const failure = await withCalls(neighbours({ long: true, run: () => Effect.fail(refused) }), (calls) =>
    Effect.flip(calls.call(request(operation))))
  assert.equal(failure, refused)
})
