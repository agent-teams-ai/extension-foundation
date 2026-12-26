import assert from "node:assert/strict"
import test from "node:test"
import { namesBindings } from "../bindings/names.ts"
import { prepareFeature } from "../features/names/support.ts"

test("the names module is bound as written by hand", async () => {
  const result = await prepareFeature([])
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
  assert.deepEqual(bound, namesBindings)
})
