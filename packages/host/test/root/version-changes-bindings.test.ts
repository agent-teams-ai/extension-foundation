import assert from "node:assert/strict"
import test from "node:test"
import { versionChangesBindings } from "../bindings/version-changes.ts"
import { prepareFeature, world } from "../features/version-changes/support.ts"

test("version-changes uses the independently named providers", async () => {
  const prepared = await prepareFeature(world())
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  const rows = prepared.composition.plan.bindings.filter((row) => row.consumerImplementationId === "extension-foundation/host/version-changes/default")
    .flatMap((row) => row.providerImplementationIds.map((provider) => ({ module: row.consumerImplementationId, slot: row.slotId, provider })))
    .toSorted((a, b) => a.slot.localeCompare(b.slot))
  assert.deepEqual(rows, versionChangesBindings)
})
