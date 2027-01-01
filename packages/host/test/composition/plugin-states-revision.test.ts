import assert from "node:assert/strict"
import test from "node:test"
import { createEntryFamily, declareModule, defineContract } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PluginStatesContract } from "../../src/features/installations/composition/installations.contracts.ts"
import { pluginStatesDeclaration } from "../../src/features/installations/composition/plugin-states.declaration.ts"
import { installationsDeclaration } from "../../src/features/installations/composition/installations.declaration.ts"
import { storageDeclaration } from "../features/installations/support.ts"

const legacy = defineContract<unknown>()({ id: "extension-foundation/host/plugin-states", revision: 1 })
const consumerDeclaration = declareModule({ moduleId: "test/state-read", implementationId: "test/state-read/default",
  owner: { authority: "test", path: ["state-read"] }, provides: [], slots: [PluginStatesContract.slot("states", required())],
})
const oldDeclaration = declareModule({ moduleId: pluginStatesDeclaration.moduleId, implementationId: pluginStatesDeclaration.implementationId,
  owner: pluginStatesDeclaration.owner, slots: pluginStatesDeclaration.slots,
  provides: pluginStatesDeclaration.provides.map(one => one.capabilityId === legacy.id ? legacy.provide() : one),
})

test("the typed corruption read protocol binds revision 2 and rejects a revision-1 provider before execution", async () => {
  const expected = { family: "exact", familyVersion: 1, token: "extension-foundation/host/plugin-states/r2" }
  assert.equal(PluginStatesContract.revision, 2)
  assert.deepEqual(pluginStatesDeclaration.provides.find(one => one.capabilityId === legacy.id)?.compatibility, expected)
  assert.deepEqual(consumerDeclaration.slots[0].compatibility, expected)
  const family = createEntryFamily<() => void>()
  let calls = 0
  const factory = () => { calls += 1 }
  const storage = family.capture(storageDeclaration, factory)
  const installations = family.capture(installationsDeclaration, factory)
  const consumer = family.capture(consumerDeclaration, factory)
  for (const declaration of [pluginStatesDeclaration, oldDeclaration]) {
    const provider = family.capture(declaration, factory)
    const result = await family.prepare({ profileId: "test/plugin-states-read-revision", modules: [storage, installations, provider, consumer], roots: { consumer },
      bindings: [{ consumerImplementationId: consumerDeclaration.implementationId, slotId: "states", providerImplementationIds: [pluginStatesDeclaration.implementationId] }],
    })
    if (declaration === oldDeclaration) {
      assert.equal(result.status, "failed")
      if (result.status === "failed") { assert.ok(result.diagnostics.some(one => one.code === "binding.compatibility-mismatch")) }
    } else {
      assert.equal(result.status, "prepared")
      if (result.status === "prepared") { assert.deepEqual(result.composition.plan.bindings.find(one => one.consumerImplementationId === consumerDeclaration.implementationId)?.compatibility, expected) }
    }
  }
  assert.equal(calls, 0)
})
