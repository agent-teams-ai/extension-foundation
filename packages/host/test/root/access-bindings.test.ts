import assert from "node:assert/strict"
import test from "node:test"
import { accessBindings } from "../bindings/access.ts"
import { neighbours, prepareFeature } from "../features/access/support.ts"

test("the access module is bound as written by hand", async () => {
  const result = await prepareFeature(neighbours())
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
    .filter(({ module }) => !module.includes("/test-root/"))
    .toSorted((left, right) => left.slot.localeCompare(right.slot))
  assert.deepEqual(bound, accessBindings)
})
