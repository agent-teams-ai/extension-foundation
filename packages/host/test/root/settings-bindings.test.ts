import assert from "node:assert/strict"
import test from "node:test"
import { settingsBindings } from "../bindings/settings.ts"
import { prepareFeature, world } from "../features/settings/support.ts"

test("the settings module is bound as written by hand", async () => {
  const result = await prepareFeature(world([]))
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
  assert.deepEqual(bound.toSorted((a, b) => a.slot.localeCompare(b.slot)), settingsBindings.toSorted((a, b) => a.slot.localeCompare(b.slot)))
})
