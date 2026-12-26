import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { faults, prepareFeature, rights, Roots } from "./support.ts"

test("the questions module composes over its neighbours", async () => {
  const result = await prepareFeature(Effect.succeed({ ...faults(createMemoryStorage()), rights }))
  assert.equal(result.status, "prepared")
})

test("a failing provider and closing during construction leave nothing built", async () => {
  const failed = await prepareFeature(Effect.fail(new Error("no database")))
  assert.equal(failed.status, "prepared")
  if (failed.status !== "prepared") {
    return
  }
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, failed.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")

  await Effect.runPromise(
    Effect.gen(function* () {
      const entered = yield* Deferred.make<void>()
      let released = false
      const blocked = Effect.acquireRelease(Effect.void, () =>
        Effect.sync(() => {
          released = true
        }),
      ).pipe(Effect.andThen(Deferred.succeed(entered, undefined)), Effect.andThen(Effect.never))
      const stuck = yield* Effect.promise(() => prepareFeature(Effect.scoped(blocked)))
      assert.equal(stuck.status, "prepared")
      if (stuck.status !== "prepared") {
        return
      }
      const fiber = yield* Effect.forkChild(Effect.provide(Roots, stuck.prepared.layer(Roots)))
      yield* Deferred.await(entered)
      yield* Fiber.interrupt(fiber)
      assert.equal(released, true)
    }),
  )
})
