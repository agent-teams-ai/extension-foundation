import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { GuardedStatesContract } from "../../src/features/guarded-states/composition/guarded-states.contracts.ts"
import { guardedStatesDeclaration } from "../../src/features/guarded-states/composition/guarded-states.declaration.ts"

// Compilation rejects the old protocol before any native Effect acquisition or factory runs.
const owner = { authority: "extension-foundation", path: ["host", "test"] }
const legacy = defineContract<unknown>()({ id: GuardedStatesContract.id, revision: 2 })
const consumer = declareModule({
  moduleId: "extension-foundation/test/guarded-consumer", implementationId: "extension-foundation/test/guarded-consumer/default",
  owner, provides: [], slots: [GuardedStatesContract.slot("guarded", required())],
})
const compile = (current: boolean) => {
  const provider = declareModule({
    moduleId: guardedStatesDeclaration.moduleId, implementationId: guardedStatesDeclaration.implementationId,
    owner: guardedStatesDeclaration.owner, provides: current ? guardedStatesDeclaration.provides : [legacy.provide()], slots: [],
  })
  const declarations = [provider, consumer]
  return compileComposition({ declarations, profile: {
    kind: "get-modular.composition-profile", schemaVersion: 1,
    profileId: "extension-foundation/test/guarded-read-revision", roots: [consumer.moduleId],
    selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
    bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "guarded", providerImplementationIds: [provider.implementationId] }],
  } })
}

test("GuardedStates accepts the current corruption protocol and rejects a revision-2 provider", async () => {
  assert.equal(GuardedStatesContract.revision, 3)
  const current = await compile(true)
  if (!current.ok) { assert.fail(JSON.stringify(current.diagnostics)) }
  const stale = await compile(false)
  assert.equal(stale.ok, false)
  assert.ok(stale.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"), JSON.stringify(stale.diagnostics))
})
