import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { prepareFeature, Roots, started, withHistory, world } from "./support.ts"

test("the module composes over the store, installations and diagnostics", async () => {
  const result = await prepareFeature(world())
  assert.equal(result.status, "prepared")
})

test("a failing provider leaves nothing built", async () => {
  const result = await prepareFeature(world(), Effect.fail(new Error("no store")))
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, result.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")
})

test("a closing Host tries a waiting line once more", async () => {
  const given = world()
  let down = false
  given.seen.fault = () => (down ? "fails" : "none")
  await withHistory(given, (history) =>
    Effect.gen(function* () {
      yield* history.start(started("a1"))
      down = true
      yield* history.finish("a1", { code: "done" })
      down = false
    }))
  assert.deepEqual(given.seen.lines.map((line) => line.kind), ["started", "finished"])
})

test("a store that hangs holds a closing Host for 5 s at most", async () => {
  const given = world()
  given.seen.fault = (line) => (line.kind === "finished" ? "hangs" : "none")
  const result = await prepareFeature(given)
  if (result.status !== "prepared") {
    assert.fail("history does not compose")
  }
  const closed = Effect.gen(function* () {
    const lifetime = Effect.flatMap(Roots, ({ feature }) =>
      Effect.gen(function* () {
        yield* feature.history.start(started("a1"))
        yield* feature.history.finish("a1", { code: "done" })
      })).pipe(Effect.provide(result.prepared.layer(Roots)))
    const closing = yield* Effect.forkChild(lifetime, { startImmediately: true })
    // 5 s for the first attempt, then 5 s for the last one.
    yield* TestClock.adjust("10 seconds")
    yield* Fiber.join(closing)
    return true
  })
  assert.equal(await Effect.runPromise(closed.pipe(Effect.provide(TestClock.layer()))), true)
})
