import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { rejectInstall } from "../../../src/features/commands/application/use-cases/reject-install.ts"
import type { InstallationSlot, TechnicalSelection, SwitchReceipt } from "../../../src/features/commands/application/ports/records.ts"

const key = { area: "notes", plugin: "acme/a" }
const pending = { binding: { operation: "original", by: { kind: "person", id: "ann" }, action: "install", choice: "fresh", acceptedAt: 0, expiresAt: 100 },
  installationId: "life-a", payload: "payload-a", successorBasis: "after", owner: "host-a", basis: "before",
  request: { domainId: "domain", attemptId: "original", basis: "before", candidate: { generationId: "generation-a", closureId: "digest", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } } } as const
const reserved: InstallationSlot = { key, domainId: "domain", generationSequence: 1, revision: 1, condition: "old", basis: "before", pending, receipts: [] }

function fixture(fresh: InstallationSlot) {
  const receipts: SwitchReceipt[] = []
  const selection: TechnicalSelection = { observe: () => Effect.succeed(fresh), resume: () => Effect.die("not used"), outcome: () => Effect.die("not used"),
    reject: (_seen, receipt) => Effect.sync(() => { receipts.push(receipt); return fresh }) }
  return { selection, receipts }
}

test("settled preparation failure rejects the same attempt using the freshly observed condition", async () => {
  const fresh = { ...reserved, revision: 2, condition: "stage-claimed", pending: { ...pending, stageClaimed: true as const } }
  const { selection, receipts } = fixture(fresh)
  await Effect.runPromise(rejectInstall(selection, reserved, "staging-failed", new Error("migration failed")))
  assert.deepEqual(receipts, [{ status: "rejected", binding: pending.binding, installationId: pending.installationId,
    request: pending.request, payload: pending.payload, reason: "staging-failed" }])
})

for (const changed of [{ owner: "new-host" }, { installationId: "life-b" }, { payload: "payload-b" },
  { request: { ...pending.request, attemptId: "successor" } }, { binding: { ...pending.binding, choice: "delete" } }]) {
  test(`an old preparation failure cannot reject a changed pending ${Object.keys(changed)[0]}`, async () => {
    const { selection, receipts } = fixture({ ...reserved, pending: { ...pending, ...changed } })
    const failure = new Error("original settled failure")
    const actual = await Effect.runPromise(Effect.flip(rejectInstall(selection, reserved, "staging-failed", failure)))
    assert.equal(actual, failure)
    assert.deepEqual(receipts, [])
  })
}
