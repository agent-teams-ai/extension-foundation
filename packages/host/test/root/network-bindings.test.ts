import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { PluginSettings } from "../../src/features/settings/index.ts"
import { capabilitiesBindings } from "../bindings/capabilities.ts"
import { networkBindings } from "../bindings/network.ts"
import { owner, prepareFeature as prepareCapabilities } from "../features/capabilities/support.ts"
import { prepareFeature as prepareNetwork } from "../features/network/support.ts"

const bound = (bindings: readonly { readonly consumerImplementationId: string; readonly slotId: string; readonly providerImplementationIds: readonly string[] }[], consumer: string) =>
  bindings
    .filter(({ consumerImplementationId }) => consumerImplementationId === `extension-foundation/host/${consumer}/default`)
    .flatMap((binding) =>
      binding.providerImplementationIds.map((provider) => ({ module: binding.consumerImplementationId, slot: binding.slotId, provider })),
    )
    .toSorted((left, right) => left.slot.localeCompare(right.slot))

test("the network module is bound as written by hand", async () => {
  const settings: PluginSettings = {
    discardReuse: () => Effect.die("unused"), reuse: () => Effect.die("unused"), retire: () => Effect.die("unused"), saveAdmitted: () => Effect.die("unused"), review: () => Effect.die("unused"), saveReviewed: () => Effect.die("unused"),
    read: () => Effect.succeed({}), save: () => Effect.void, removeAll: () => Effect.void, secret: () => Effect.succeed(undefined),
  }
  const result = await prepareNetwork(Effect.succeed(settings))
  assert.equal(result.status, "prepared")
  if (result.status === "prepared") {
    assert.deepEqual(bound(result.composition.plan.bindings, "network"), networkBindings)
  }
})

test("the capabilities module is bound as written by hand", async () => {
  const result = await prepareCapabilities(Effect.succeed(owner("application", [])))
  assert.equal(result.status, "prepared")
  if (result.status === "prepared") {
    assert.deepEqual(bound(result.composition.plan.bindings, "capabilities"), capabilitiesBindings)
  }
})
