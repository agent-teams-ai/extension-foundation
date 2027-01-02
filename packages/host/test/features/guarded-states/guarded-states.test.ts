import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { InvalidValue } from "../../../src/features/installations/contracts/errors.ts"
import type { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import { caller, cause, mine, scenario, tally, world } from "./support.ts"
import type { World } from "./support.ts"

const noRight = (error: unknown) => error instanceof InvalidValue && error.problems.join() === "no right"
const settle = Effect.gen(function* () {
  for (let step = 0; step < 100; step += 1) {
    yield* Effect.yieldNow
  }
})
const failed = (error: CallFailed) => [error.code, error.retry]

test("without the right an object state is refused for read, write and watch, a person state is not asked", async () => {
  const refusals: ReadonlyArray<World["may"]> = [
    async () => [false],
    async () => [],
    async () => [true, true],
    async () => {
      throw new Error("the application is down")
    },
  ]
  for (const may of refusals) {
    const seen = world()
    seen.may = may
    await scenario(seen, (guarded) =>
      Effect.gen(function* () {
        const written = yield* Effect.flip(guarded.write(tally("p1"), { value: 4, activity: "a1" }))
        assert.ok(noRight(written))
        assert.ok(noRight(yield* Effect.flip(guarded.read(tally("p1")))))
        assert.ok(noRight(yield* Effect.flip(guarded.watch(tally("p1"), () => undefined))))
        seen.asked.length = 0
        yield* guarded.write(mine, { value: 2, activity: "a2" })
        assert.equal((yield* guarded.read(mine)).value, 2)
        assert.deepEqual(seen.asked, [])
        seen.may = async (questions) => questions.map(() => true)
        assert.equal((yield* guarded.read(tally("p1"))).value, 0, "nothing was stored")
      }),
    )
  }
})

test("the right is asked for the object, with the effect of the call, and no answer in 5 s is a refusal", async () => {
  const seen = world()
  await scenario(seen, (guarded) =>
    Effect.gen(function* () {
      yield* guarded.write(tally("p1"), { value: 1, activity: "a1" })
      yield* guarded.read(tally("p1"))
      const question = (effect: string) => ({
        action: "acme/notes/tally",
        effect,
        object: { type: "acme/project", id: ["p1"] },
      })
      assert.deepEqual(seen.asked, [question("change"), question("change"), question("read"), question("read")])
      seen.may = () => new Promise(() => undefined)
      const reading = yield* Effect.forkChild(Effect.flip(guarded.read(tally("p1"))), { startImmediately: true })
      yield* settle
      yield* TestClock.adjust("5 seconds")
      assert.ok(noRight(yield* Fiber.join(reading)))
    }),
  )
})

test("a watch delivers each change after asking again, and ends with its scope", async () => {
  const seen = world()
  await scenario(seen, (guarded) =>
    Effect.gen(function* () {
      const values: unknown[] = []
      yield* Effect.scoped(
        Effect.gen(function* () {
          const watch = yield* guarded.watch(tally("p1"), () => {
            values.push(watch.read().value)
          })
          yield* guarded.write(tally("p1"), { value: 1, activity: "a1" })
          yield* settle
          yield* guarded.write(tally("p1"), { value: 2, activity: "a2" })
          yield* settle
        }),
      )
      seen.asked.length = 0
      yield* guarded.write(tally("p1"), { value: 3, activity: "a3" })
      yield* settle
      assert.deepEqual(values, [1, 2])
      assert.equal(seen.asked.length, 2)
    }),
  )
})

test("the right goes while a watch is open: the listener is not called again", async () => {
  const seen = world()
  let notified = 0
  await scenario(seen, (guarded) =>
    Effect.gen(function* () {
      const watch = yield* guarded.watch(tally("p1"), () => {
        notified += 1
      })
      // The write passes, the question before the notification does not.
      let answers = [true, true, false]
      seen.may = async () => [answers.shift() ?? true]
      yield* guarded.write(tally("p1"), { value: 2, activity: "a1" })
      yield* settle
      yield* guarded.write(tally("p1"), { value: 3, activity: "a2" })
      yield* settle
      assert.deepEqual([notified, watch.read().value], [0, 0])
    }),
  )
})

const read = (guarded: Parameters<Parameters<typeof scenario>[1]>[0], state: string, key?: { id: string }) =>
  guarded.readForeign("team", caller, { state, itemKey: key }, cause)

test("another plugin reads a state only when access allows it", async () => {
  const seen = world()
  seen.decide = () => ({ allowed: false, retry: "after-grant", reason: "no grant" })
  await scenario(seen, (guarded) =>
    Effect.gen(function* () {
      yield* guarded.write(tally("p1"), { value: 6, activity: "a1" })
      const refused = yield* Effect.flip(read(guarded, "acme/notes/tally", { id: "p1" }))
      assert.deepEqual(failed(refused), ["denied", "after-grant"])
      assert.deepEqual(seen.requests, [
        { area: "team", target: "acme/notes/tally", input: { id: "p1" }, caller, cause },
      ])
      seen.decide = () => ({ allowed: true, limits: [], objects: "every" })
      assert.equal(yield* read(guarded, "acme/notes/tally", { id: "p1" }), 6)
      assert.equal(yield* read(guarded, "acme/notes/mine"), 0)
      assert.equal(seen.requests.at(-1)?.input, null)
      seen.may = async () => [false]
      const lost = yield* Effect.flip(read(guarded, "acme/notes/tally", { id: "p1" }))
      assert.deepEqual(failed(lost), ["denied", "never"])
      seen.decide = () => ({ allowed: false, retry: "never", reason: "not open" })
      const closed = yield* Effect.flip(read(guarded, "acme/notes/mine"))
      assert.deepEqual(failed(closed), ["denied", "never"])
    }),
  )
})

test("an unresolved foreign target is unavailable before access is asked", async () => {
  const seen = world()
  await scenario(seen, (guarded) =>
    Effect.gen(function* () {
      const unknown = yield* Effect.flip(read(guarded, "acme/notes/nothing"))
      // resolveForeign cannot establish a lifetime; readForeign maps that InvalidValue to unavailable.
      assert.deepEqual(failed(unknown), ["unavailable", "later"])
      assert.deepEqual(seen.requests, [])
    }),
  )
})


test("a delayed foreign read never returns a value from a replaced installation, generation or data set", async () => {
  for (const next of [
    { installationId: "reinstalled", generationId: "test-generation", data: "test-data" },
    { installationId: "test-installation", generationId: "test-generation", data: "replacement-data" },
    { installationId: "test-installation", generationId: "next-generation", data: "test-data" },
  ]) {
    const seen = world()
    await scenario(seen, (guarded) => Effect.gen(function* () {
      yield* guarded.write(tally("p1"), { value: 17, activity: "old" })
      const entered = yield* Deferred.make<void>()
      const resume = yield* Deferred.make<void>()
      seen.beforeRead = () => Deferred.succeed(entered, void 0).pipe(Effect.andThen(Deferred.await(resume)))
      const pending = yield* Effect.forkChild(Effect.flip(guarded.readForeign("team", caller, { state: "acme/notes/tally", itemKey: { id: "p1" } }, cause)))
      yield* Deferred.await(entered)
      seen.installation = next
      yield* Deferred.succeed(resume, void 0)
      assert.deepEqual(failed(yield* Fiber.join(pending)), ["unavailable", "later"])
    }))
  }
})

test("a delayed foreign read rejects changed object mapping before delivering its old value", async () => {
  const seen = world()
  await scenario(seen, (guarded) => Effect.gen(function* () {
    yield* guarded.write(tally("p1"), { value: 23, activity: "old" })
    const entered = yield* Deferred.make<void>()
    const resume = yield* Deferred.make<void>()
    seen.beforeRead = () => Deferred.succeed(entered, void 0).pipe(Effect.andThen(Deferred.await(resume)))
    const pending = yield* Effect.forkChild(Effect.flip(guarded.readForeign("team", caller, { state: "acme/notes/tally", itemKey: { id: "p1" } }, cause)))
    yield* Deferred.await(entered)
    seen.mappedObject = { type: "acme/project", id: ["p2"] }
    yield* Deferred.succeed(resume, void 0)
    assert.deepEqual(failed(yield* Fiber.join(pending)), ["denied", "never"])
  }))
})
