import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { CallsContract } from "../../../src/features/calls/composition/calls.contracts.ts"
import { neighbours, prepareFeature, Roots } from "./support.ts"

test("the module composes over actions, access and capabilities", async () => {
  const result = await prepareFeature(neighbours())
  assert.equal(result.status, "prepared")
})

test("a failing provider leaves nothing built", async () => {
  const result = await prepareFeature(neighbours(), Effect.fail(new Error("no access")))
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, result.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")
})

test("the captured call contract refuses the previous revision", async () => {
  for (const [contract, previous] of [[CallsContract, 2]] as const) {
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
