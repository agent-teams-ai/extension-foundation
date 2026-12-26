import assert from "node:assert/strict"
import test from "node:test"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { guardedStatesBindings } from "../../bindings/guarded-states.ts"
import { prepareGuarded, world } from "./support.ts"

test("guarded states compose over states, access and rights", async () => {
  const result = await prepareGuarded(world(), createMemoryStorage())
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const bound = result.composition.plan.bindings
    .flatMap((binding) =>
      binding.providerImplementationIds.map((provider) => ({
        module: binding.consumerImplementationId,
        slot: binding.slotId,
        provider,
      })),
    )
    .filter(({ module }) => module === "extension-foundation/host/guarded-states/default")
  assert.deepEqual(bound.toSorted((a, b) => a.slot.localeCompare(b.slot)), guardedStatesBindings)
})
