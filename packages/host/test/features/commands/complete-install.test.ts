import assert from "node:assert/strict"
import test from "node:test"
import { Data, Effect } from "effect"
import { completeInstall } from "../../../src/features/commands/application/use-cases/complete-install.ts"
import type { Installation, InstallationSlot, Selection, SwitchReceipt } from "../../../src/features/commands/application/ports/records.ts"

class LostReply extends Data.TaggedError("LostReply") {}
const by = { kind: "person", id: "ann" } as const
const request = { domainId: "domain", attemptId: "operation", basis: "before", candidate: { generationId: "generation", closureId: "digest", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } } as const
const receipt: SwitchReceipt = { status: "committed", binding: { operation: "operation", by, action: "install", choice: "fresh", acceptedAt: 0, expiresAt: 100 },
  installationId: "life", request, payload: "payload", head: { generationId: "generation", revision: "head" } }
const installation: Installation = { key: { area: "work", plugin: "a/plugin" }, revision: 1, domainId: "domain", generationSequence: 1,
  installationId: "life", generationId: "generation", headRevision: "head", basis: "head", generation: 1, data: "set", digest: "digest", version: "1.0.0", source: "mem:plugin", enabled: true, runsAs: by }
const slot: InstallationSlot = { key: installation.key, domainId: "domain", generationSequence: 1, revision: 1, condition: "before", basis: "before", receipts: [] }

for (const known of [receipt, { ...receipt, payload: "other" }, undefined]) {
  test(`lost publication reply reconciles only the original receipt: ${known?.payload ?? "unavailable"}`, async () => {
    let writes = 0
    const failure = new LostReply()
    const selection: Selection = { observe: () => Effect.die("unexpected observe"), reserveAdmitted: () => Effect.die("unexpected reserve"), pending: () => Effect.die("unexpected pending"),
      completeAdmitted: () => Effect.suspend(() => { writes += 1; return Effect.fail(failure) }), outcome: () => Effect.succeed(known) }
    const work = completeInstall(selection, slot, { receipt, installation }, () => Effect.void)
    if (known === receipt) await Effect.runPromise(work)
    else assert.equal(await Effect.runPromise(Effect.flip(work)), failure)
    assert.equal(writes, 1)
  })
}
