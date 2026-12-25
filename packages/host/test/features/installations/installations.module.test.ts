import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Fiber } from "effect"
import { createMemoryStorage } from "../../../src/testing.ts"
import { installationsBindings } from "../../bindings/installations.ts"
import { prepareFeature, Roots } from "./support.ts"

test("the composition binds storage as written by hand", async () => {
  const result = await prepareFeature(Effect.succeed(createMemoryStorage()))
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") return
  const bound = result.composition.plan.bindings.flatMap((binding) => binding.providerImplementationIds.map(
    (provider) => ({ module: binding.consumerImplementationId, slot: binding.slotId, provider })))
    .filter(({ module }) => !module.includes("/test-root/"))
    .toSorted((left, right) => left.module.localeCompare(right.module))
  assert.deepEqual(bound, installationsBindings)
})

test("a failing provider and closing during construction leave nothing built", async () => {
  const failed = await prepareFeature(Effect.fail(new Error("no database")))
  assert.equal(failed.status, "prepared")
  if (failed.status !== "prepared") return
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, failed.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")

  await Effect.runPromise(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    let released = false
    const blocked = Effect.acquireRelease(Effect.void, () => Effect.sync(() => { released = true })).pipe(
      Effect.andThen(Deferred.succeed(entered, undefined)), Effect.andThen(Effect.never))
    const stuck = yield* Effect.promise(() => prepareFeature(Effect.scoped(blocked)))
    assert.equal(stuck.status, "prepared")
    if (stuck.status !== "prepared") return
    const fiber = yield* Effect.forkChild(Effect.provide(Roots, stuck.prepared.layer(Roots)))
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(fiber)
    assert.equal(released, true)
  }))
})
