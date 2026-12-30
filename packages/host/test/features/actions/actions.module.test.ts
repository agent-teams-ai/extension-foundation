import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { ActionsContract, RunningContract } from "../../../src/features/actions/composition/actions.contracts.ts"
import { Feature, eventsValue, prepareActions, world } from "./support.ts"

test("the actions module composes over its neighbours and closes, also during construction", async () => {
  const result = await prepareActions(world())
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const layer = result.prepared.layer(Feature, { inputs: { events: eventsValue([]), collections: { "extension-foundation/host/application-collections": [] } } })
  assert.equal((await Effect.runPromise(Effect.exit(Effect.provide(Feature, layer))))._tag, "Success")
  await Effect.runPromise(
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(Effect.provide(Feature, layer))
      yield* Fiber.interrupt(fiber)
    }),
  )
})

test("action publication and captured runtime contracts refuse the previous revision", async () => {
  for (const [contract, previous] of [[ActionsContract, 6], [RunningContract, 5]] as const) {
    const owner = { authority: "extension-foundation", path: ["host"] }
    const provider = declareModule({ moduleId: "extension-foundation/host/test-source",
      implementationId: "extension-foundation/host/test-source/default", owner,
      provides: [contract.provide()], slots: [] })
    for (const stale of [false, true]) {
      const wanted = stale ? defineContract<object>()({ id: contract.id, revision: previous }) : contract
      const consumer = declareModule({ moduleId: "extension-foundation/host/test-consumer",
        implementationId: "extension-foundation/host/test-consumer/default", owner,
        provides: [], slots: [wanted.slot("source", required())] })
      const declarations = [provider, consumer]
      const result = await compileComposition({ declarations, profile: {
        kind: "get-modular.composition-profile", schemaVersion: 1, profileId: "extension-foundation/host/test-revision",
        roots: [consumer.moduleId],
        selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
        bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "source",
          providerImplementationIds: [provider.implementationId] }],
      } })
      assert.equal(result.ok, !stale)
      if (!result.ok) assert.ok(result.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"))
    }
  }
})
