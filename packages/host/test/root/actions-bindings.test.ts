import assert from "node:assert/strict"
import test from "node:test"
import { actionsBindings } from "../bindings/actions.ts"
import { diagnosticsBindings } from "../bindings/diagnostics.ts"
import { prepareActions, world } from "../features/actions/support.ts"
import { prepareDiagnostics } from "../features/diagnostics/support.ts"

const bound = (result: Awaited<ReturnType<typeof prepareActions>> | Awaited<ReturnType<typeof prepareDiagnostics>>) => {
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return []
  }
  return result.composition.plan.bindings
    .flatMap((binding) =>
      binding.providerImplementationIds.map((provider) => ({
        module: binding.consumerImplementationId,
        slot: binding.slotId,
        provider,
      })),
    )
    .filter(({ module }) => !module.includes("/test-root/"))
    .toSorted((left, right) => `${left.module} ${left.slot}`.localeCompare(`${right.module} ${right.slot}`))
}

test("the actions and diagnostics modules are bound as written by hand", async () => {
  assert.deepEqual(bound(await prepareActions(world())), actionsBindings)
  assert.deepEqual(bound(await prepareDiagnostics()), diagnosticsBindings)
})
