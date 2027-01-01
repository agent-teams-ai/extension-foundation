import assert from "node:assert/strict"
import test from "node:test"
import { compileComposition, required } from "@get-modular/core"
import { declareModule, defineContract } from "@get-modular/assembly"
import { ConnectionsContract } from "../../../src/features/connections/composition/connections.contracts.ts"
import type { Connections } from "../../../src/features/connections/contracts/connections.ts"
import type { AssetDelivery, ClaimFacet } from "../../../src/features/connections/index.ts"

const oldIssue = async () => "token"
// @ts-expect-error The old token-only claim result cannot satisfy the current receipt contract.
const invalidIssue: ClaimFacet["issue"] = oldIssue
void invalidIssue

test("the current connection capability rejects revision 2 through 10 providers before construction", async () => {
  const old2 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 2 })
  const old4 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 4 })
  const old3 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 3 })
  const old5 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 5 })
  const old6 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 6 })
  const old7 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 7 })
  const old8 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 8 })
  const old9 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 9 })
  const old10 = defineContract<Connections<AssetDelivery>>()({ id: "extension-foundation/host/connections", revision: 10 })
  const owner = { authority: "test", path: ["claims"] }
  const provider = (stale: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | undefined) => declareModule({ moduleId: "test/connection-provider", implementationId: "test/connection-provider/default",
    owner, provides: [stale === 2 ? old2.provide() : stale === 3 ? old3.provide() : stale === 4 ? old4.provide() : stale === 5 ? old5.provide() : stale === 6 ? old6.provide() : stale === 7 ? old7.provide() : stale === 8 ? old8.provide() : stale === 9 ? old9.provide() : stale === 10 ? old10.provide() : ConnectionsContract.provide()], slots: [] })
  const consumer = declareModule({ moduleId: "test/connection-consumer", implementationId: "test/connection-consumer/default",
    owner, provides: [], slots: [ConnectionsContract.slot("connection", required())] })
  const compile = async (stale: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | undefined) => {
    const source = provider(stale)
    return compileComposition({ declarations: [source, consumer], profile: {
      kind: "get-modular.composition-profile", schemaVersion: 1, profileId: "test/claim-contract", roots: [consumer.moduleId],
      selections: [source, consumer].map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
      bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "connection", providerImplementationIds: [source.implementationId] }],
    } })
  }
  assert.equal((await compile(undefined)).ok, true)
  for (const revision of [2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
    const mismatch = await compile(revision)
    assert.equal(mismatch.ok, false)
    assert.ok(mismatch.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"))
  }
})
