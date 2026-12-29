import assert from "node:assert/strict"
import test from "node:test"
import { compileComposition, required } from "@get-modular/core"
import { declareModule, defineContract } from "@get-modular/assembly"
import { ConnectionsContract } from "../../../src/features/connections/composition/connections.contracts.ts"
import type { Connections } from "../../../src/features/connections/contracts/connections.ts"
import type { AssetDelivery } from "../../../src/features/connections/index.ts"

test("the current connection capability rejects a revision 2 provider before construction", async () => {
  const old = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 2 })
  const owner = { authority: "test", path: ["claims"] }
  const provider = (stale: boolean) => declareModule({ moduleId: "test/connection-provider", implementationId: "test/connection-provider/default",
    owner, provides: [stale ? old.provide() : ConnectionsContract.provide()], slots: [] })
  const consumer = declareModule({ moduleId: "test/connection-consumer", implementationId: "test/connection-consumer/default",
    owner, provides: [], slots: [ConnectionsContract.slot("connection", required())] })
  const compile = async (stale: boolean) => {
    const source = provider(stale)
    return compileComposition({ declarations: [source, consumer], profile: {
      kind: "get-modular.composition-profile", schemaVersion: 1, profileId: "test/claim-contract", roots: [consumer.moduleId],
      selections: [source, consumer].map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
      bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "connection", providerImplementationIds: [source.implementationId] }],
    } })
  }
  assert.equal((await compile(false)).ok, true)
  const mismatch = await compile(true)
  assert.equal(mismatch.ok, false)
  assert.ok(mismatch.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"))
})
