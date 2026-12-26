import assert from "node:assert/strict"
import test from "node:test"
import { guardedStatesBindings } from "../bindings/guarded-states.ts"
import { prepareGuarded, world } from "../features/guarded-states/support.ts"

test("the guarded states module is bound as written by hand", async () => {
  const result = await prepareGuarded(world())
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
  assert.deepEqual(bound.toSorted((left, right) => left.slot.localeCompare(right.slot)), guardedStatesBindings)
})
