import assert from "node:assert/strict"
import test from "node:test"
import { createEntryFamily, declareModule, defineContract } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { Effect } from "effect"
import type { StateSets } from "../../src/features/installations/contracts/state-sets.ts"
import { StateSetsContract } from "../../src/features/installations/composition/installations.contracts.ts"
import { installationsDeclaration } from "../../src/features/installations/composition/installations.declaration.ts"
import { pluginStatesDeclaration } from "../../src/features/installations/composition/plugin-states.declaration.ts"
import { storageDeclaration } from "../features/installations/support.ts"

// An old method is structurally assignable. Only the real capability revision can reject its binding.
const oldPort: Pick<StateSets, "cleanupRejected"> = { cleanupRejected: (_key, _target) => Effect.void }
const legacy = defineContract<typeof oldPort>()({ id: "extension-foundation/host/state-sets", revision: 1 })
const root = declareModule({
  moduleId: "test/state-sets-consumer", implementationId: "test/state-sets-consumer/default",
  owner: { authority: "test", path: ["state-sets-consumer"] }, provides: [],
  slots: [StateSetsContract.slot("sets", required())],
})
const oldDeclaration = declareModule({
  moduleId: pluginStatesDeclaration.moduleId, implementationId: pluginStatesDeclaration.implementationId,
  owner: pluginStatesDeclaration.owner, slots: pluginStatesDeclaration.slots,
  provides: pluginStatesDeclaration.provides.map(one => one.capabilityId === legacy.id ? legacy.provide() : one),
})

test("the real StateSets provider and required binding pin revision 2; a two-argument revision-1 provider is rejected before execution", async () => {
  const expected = { family: "exact", familyVersion: 1, token: "extension-foundation/host/state-sets/r2" }
  assert.equal(StateSetsContract.revision, 2)
  assert.deepEqual(pluginStatesDeclaration.provides.find(one => one.capabilityId === "extension-foundation/host/state-sets")?.compatibility, expected)
  assert.deepEqual(root.slots[0].compatibility, expected)
  const family = createEntryFamily<() => unknown>()
  let calls = 0
  const factory = () => { calls += 1; return oldPort }
  const storage = family.capture(storageDeclaration, factory)
  const installations = family.capture(installationsDeclaration, factory)
  const consumer = family.capture(root, factory)
  for (const declaration of [pluginStatesDeclaration, oldDeclaration]) {
    const provider = family.capture(declaration, factory)
    const result = await family.prepare({ profileId: "test/state-sets-revision",
      modules: [storage, installations, provider, consumer], roots: { consumer },
      bindings: [{ consumerImplementationId: root.implementationId, slotId: "sets", providerImplementationIds: [pluginStatesDeclaration.implementationId] }],
    })
    if (declaration === oldDeclaration) {
      assert.equal(result.status, "failed")
      if (result.status === "failed") assert.ok(result.diagnostics.some(one => one.code === "binding.compatibility-mismatch"))
    } else {
      assert.equal(result.status, "prepared")
      if (result.status === "prepared") {
        const binding = result.composition.plan.bindings.find(one => one.consumerImplementationId === root.implementationId && one.slotId === "sets")
        assert.deepEqual(binding?.providerImplementationIds, ["extension-foundation/host/plugin-states/default"])
        assert.deepEqual(binding?.compatibility, expected)
      }
    }
  }
  assert.equal(calls, 0, "declaration compatibility is enforced before any provider, consumer or cleanup executes")
})
