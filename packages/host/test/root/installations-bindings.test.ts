import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage } from "../../src/testing.ts"
import { installationsBindings } from "../bindings/installations.ts"
import { prepareFeature } from "../features/installations/support.ts"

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
    .toSorted((left, right) => left.module.localeCompare(right.module))
  assert.deepEqual(bound, installationsBindings)
})
