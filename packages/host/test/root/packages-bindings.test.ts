import assert from "node:assert/strict"
import test from "node:test"
import { packagesBindings } from "../bindings/packages.ts"
import { prepareFeature } from "../features/packages/support.ts"

test("the packages modules are bound as written by hand", async () => {
  const result = await prepareFeature()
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
  assert.deepEqual(bound, packagesBindings)
})
