import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../src/testing.ts"
import { installationsBindings } from "../bindings/installations.ts"
import { prepareFeature } from "../features/installations/support.ts"

interface BindingRow { readonly module: string; readonly slot: string; readonly provider: string }
const compareRows = (left: BindingRow, right: BindingRow): number =>
  left.module.localeCompare(right.module) || left.slot.localeCompare(right.slot) || left.provider.localeCompare(right.provider)

test("the installations modules are bound as written by hand", async () => {
  const result = await prepareFeature(Effect.succeed(createMemoryStorage()))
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
    .toSorted(compareRows)
  assert.deepEqual(bound, installationsBindings.toSorted(compareRows))
})
