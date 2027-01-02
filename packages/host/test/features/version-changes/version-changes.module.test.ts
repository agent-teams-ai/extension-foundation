import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect, Exit, Fiber } from "effect"
import { prepareFeature, Roots, world } from "./support.ts"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { VersionChangesContract } from "../../../src/features/version-changes/composition/version-changes.contracts.ts"

test("native Effect construction exposes one version-changes capability", async () => {
  const given = world()
  const prepared = await prepareFeature(given)
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.scoped(Effect.flatMap(Roots, ({ feature }) => Effect.sync(() => {
    assert.deepEqual(Object.keys(feature.changes).sort(), ["affected", "data", "migrate", "oneWay", "takeBack"])
  })).pipe(Effect.provide(prepared.prepared.layer(Roots)))))
  assert.equal(given.seen.open, 0)
})

test("failed provider construction starts no staging operation", async () => {
  const given = world()
  const prepared = await prepareFeature(given, Effect.fail(new Error("provider unavailable")))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  const exit = await Effect.runPromiseExit(Effect.scoped(Roots.pipe(Effect.provide(prepared.prepared.layer(Roots)))))
  assert.ok(Exit.isFailure(exit)); assert.equal(given.seen.stages, 0); assert.equal(given.seen.open, 0)
})

test("closing during provider construction runs its finalizer and never materializes staging", async () => {
  const given = world()
  await Effect.runPromise(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>()
    let held = false
    const acquire = Effect.gen(function* () { held = true; yield* Deferred.succeed(entered, undefined); yield* Effect.never })
      .pipe(Effect.ensuring(Effect.sync(() => { held = false })))
    const prepared = yield* Effect.promise(() => prepareFeature(given, acquire))
    if (prepared.status !== "prepared") return assert.fail("not prepared")
    const building = yield* Effect.forkChild(Effect.scoped(Roots.pipe(Effect.provide(prepared.prepared.layer(Roots)))), { startImmediately: true })
    yield* Deferred.await(entered)
    yield* Fiber.interrupt(building)
    assert.equal(held, false)
  }))
  assert.equal(given.seen.stages, 0); assert.equal(given.seen.open, 0)
})


test("the portable failure contract accepts revision 2 and rejects a revision 1 consumer", async () => {
  const owner = { authority: "extension-foundation", path: ["host"] }
  const provider = declareModule({ moduleId: "extension-foundation/host/test-version-source",
    implementationId: "extension-foundation/host/test-version-source/default", owner,
    provides: [VersionChangesContract.provide()], slots: [] })
  for (const stale of [false, true]) {
    const wanted = stale ? defineContract<object>()({ id: VersionChangesContract.id, revision: 1 }) : VersionChangesContract
    const consumer = declareModule({ moduleId: "extension-foundation/host/test-version-consumer",
      implementationId: "extension-foundation/host/test-version-consumer/default", owner,
      provides: [], slots: [wanted.slot("changes", required())] })
    const declarations = [provider, consumer]
    const result = await compileComposition({ declarations, profile: {
      kind: "get-modular.composition-profile", schemaVersion: 1, profileId: "extension-foundation/host/test-version-revision",
      roots: [consumer.moduleId],
      selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
      bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "changes",
        providerImplementationIds: [provider.implementationId] }],
    } })
    assert.equal(result.ok, !stale)
    if (!result.ok) assert.ok(result.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"))
  }
})
