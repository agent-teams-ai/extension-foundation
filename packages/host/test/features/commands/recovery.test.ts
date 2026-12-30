import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { recoverSelections } from "../../../src/features/commands/application/use-cases/recover-selection.ts"
import { settledRecovery } from "../../../src/features/commands/application/records/recovery-claims.ts"
import type { Recovering } from "../../../src/features/commands/application/use-cases/recover-selection.ts"
import type { InstallationSlot, PendingDraft, PendingSwitch, SwitchReceipt } from "../../../src/features/commands/application/ports/records.ts"
import type { RecoveryClaims } from "../../../src/features/commands/application/ports/recovery.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"

function fixture(vacant = false) {
  const selected = installationOf(), key = selected.key
  const pending: PendingSwitch = { binding: { operation: "original", by: selected.runsAs, action: vacant ? "install" : "update", choice: "fresh", acceptedAt: 0, expiresAt: 100_000 },
    installationId: selected.installationId, owner: "previous-process", basis: selected.basis, successorBasis: "after", payload: "payload", stageClaimed: true,
    target: { version: "2.0.0", digest: "target-digest", source: "mem:target", data: "partial-target", at: 0 },
    request: { domainId: selected.domainId, attemptId: "original", basis: selected.basis, candidate: { generationId: "new-generation", closureId: "target-digest", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } } }
  let slot: InstallationSlot = { key, domainId: selected.domainId, generationSequence: 2, revision: 1, condition: "before", basis: selected.basis,
    ...(vacant ? {} : { installation: selected }), pending, receipts: [] }
  let observes = 0, rejects = 0, lostReply = false
  const failed = () => new StorageFailed({ cause: { code: "test-unavailable" } })
  const deps: Recovering = { restoreCommitted: () => Effect.die("unexpected committed restoration"), recoverRemoval: () => Effect.die("unexpected removal recovery"), session: { exclusiveOwner: Effect.succeed("current-process") }, failures: { revision: () => failed() },
    selection: { pending: () => Effect.succeed([{ key, revision: slot.revision, pending }]) },
    technicalSelection: {
      observe: () => Effect.sync(() => { observes += 1; return structuredClone(slot) }),
      resume: (seen) => Effect.sync(() => { assert.equal(seen.condition, slot.condition); slot = { ...slot, condition: "resumed", revision: 2, pending: { ...pending, owner: "current-process" } }; return structuredClone(slot) }),
      reject: (seen, receipt) => Effect.suspend(() => {
        assert.equal(seen.condition, slot.condition); rejects += 1
        const { pending: _pending, ...base } = slot
        slot = { ...base, revision: 3, condition: "rejected", receipts: [...base.receipts, receipt] }
        return lostReply ? Effect.fail(failed()) : Effect.succeed(structuredClone(slot))
      }),
      outcome: () => Effect.succeed<SwitchReceipt | undefined>(slot.receipts.at(-1)),
    } }
  return { deps, selected, pending, slot: () => slot, observes: () => observes, rejects: () => rejects, loseReply: () => { lostReply = true },
    replacePending: () => { slot = { ...slot, pending: { ...pending, binding: { ...pending.binding, operation: "new-operation" } } } },
    commitBeforeRead: (next = selected) => { const { pending: _old, ...base } = slot; slot = { ...base, installation: next,
      receipts: [{ status: "committed", binding: pending.binding, installationId: pending.installationId, request: pending.request, payload: pending.payload,
        head: { generationId: next.generationId, revision: next.headRevision } }] } },
    replaceInstallation: (next: typeof selected) => { slot = { ...slot, installation: next } },
    unclaimedReservation: (): PendingDraft => {
      const { stageClaimed: _claim, ...unclaimed } = pending
      slot = { ...slot, pending: unclaimed }
      const { owner: _owner, payload: _payload, successorBasis: _basis, binding, ...draft } = unclaimed
      const { acceptedAt: _at, expiresAt: _expires, ...original } = binding
      return { ...draft, binding: original }
    },
  }
}

for (const vacant of [false, true]) test(`cold stage claim is fenced without publication or data loss, vacant=${vacant}`, async () => {
  const world = fixture(vacant)
  world.loseReply()
  const debts = await Effect.runPromise(recoverSelections(world.deps, world.selected.key.area, new Map()))
  assert.equal(world.rejects(), 1)
  assert.equal(world.slot().pending, undefined)
  assert.equal(world.slot().installation, vacant ? undefined : world.selected)
  assert.equal(world.slot().receipts.at(-1)?.status, "rejected")
  assert.equal(world.slot().receipts.at(-1)?.binding.operation, "original")
  assert.deepEqual(debts.map((debt) => { assert.ok("operation" in debt && "set" in debt); return [debt.operation, debt.set, debt.phase] }), [["original", "partial-target", "data"]])
})

test("uncertain writer exclusion leaves the accepted operation pending and makes no mutation", async () => {
  const world = fixture()
  const deps = { ...world.deps, session: { exclusiveOwner: Effect.fail(new StorageFailed({ cause: "profile unavailable" })) } }
  assert.equal((await Effect.runPromise(recoverSelections(deps, world.selected.key.area, new Map())))[0]?.phase, "recovery")
  assert.equal(world.observes(), 0)
  assert.equal(world.rejects(), 0)
  assert.equal(world.slot().pending?.payload, world.pending.payload)
})


test("a discovered operation never rejects a newer operation or restages a canonical commit", async () => {
  const changed = fixture()
  changed.replacePending()
  assert.equal((await Effect.runPromise(recoverSelections(changed.deps, changed.selected.key.area, new Map())))[0]?.code, "pending")
  assert.equal(changed.rejects(), 0)
  assert.equal(changed.slot().pending?.binding.operation, "new-operation")
  const committed = fixture()
  committed.commitBeforeRead()
  assert.deepEqual(await Effect.runPromise(recoverSelections(committed.deps, committed.selected.key.area, new Map())), [])
  assert.equal(committed.rejects(), 0)
})

test("an attempt already owned by this live process is not a cold cancellation target", async () => {
  const world = fixture()
  const deps = { ...world.deps, session: { exclusiveOwner: Effect.succeed("previous-process") } }
  assert.equal((await Effect.runPromise(recoverSelections(deps, world.selected.key.area, new Map())))[0]?.code, "pending")
  assert.equal(world.rejects(), 0)
  assert.equal(world.slot().pending?.stageClaimed, true)
})

test("an uncertain reservation needs actual original settlement and exact canonical intent before same-owner fencing", async () => {
  const world = fixture(true), draft = world.unclaimedReservation(), claims: RecoveryClaims = new Map()
  let settled = false
  const id = JSON.stringify([world.selected.key.plugin, "original"])
  claims.set(id, { origin: "reservation", expected: { key: world.selected.key, domainId: world.selected.domainId, draft }, settled: () => settled })
  const deps = { ...world.deps, session: { exclusiveOwner: Effect.succeed("previous-process") },
    technicalSelection: { ...world.deps.technicalSelection, resume: (slot: InstallationSlot) => Effect.succeed(slot) } }
  const unlisted = { ...deps, selection: { pending: () => Effect.succeed([]) } }
  assert.equal((await Effect.runPromise(recoverSelections(unlisted, world.selected.key.area, claims)))[0]!.phase, "recovery")
  assert.equal(world.observes(), 0)
  assert.equal(claims.size, 1)
  assert.equal(world.rejects(), 0)
  settled = true
  // A reservation may become visible between the passive scan and its fresh read. Keep exact evidence for the next pass.
  assert.equal((await Effect.runPromise(recoverSelections(unlisted, world.selected.key.area, claims)))[0]!.phase, "recovery")
  assert.equal(claims.size, 1)
  assert.equal(world.rejects(), 0)
  await Effect.runPromise(recoverSelections(deps, world.selected.key.area, claims))
  assert.equal(world.rejects(), 1)
  assert.equal(world.slot().receipts[0]!.status, "rejected")
  assert.equal(claims.size, 0)

  const changed = fixture(true), changedDraft = changed.unclaimedReservation()
  const other: RecoveryClaims = new Map([[id, { origin: "reservation", expected: { key: changed.selected.key,
    domainId: changed.selected.domainId, draft: { ...changedDraft, installationId: "another-lifetime" } }, settled: () => true }]])
  const changedDeps = { ...changed.deps, session: deps.session }
  assert.equal((await Effect.runPromise(recoverSelections(changedDeps, changed.selected.key.area, other)))[0]!.phase, "recovery")
  assert.equal(changed.rejects(), 0)
  assert.equal(changed.slot().pending?.binding.operation, "original")
})

test("only an exact original settled Host claim permits same-process fencing and preserves its safe refusal", async () => {
  const world = fixture(), claims = new Map()
  settledRecovery(claims, world.slot(), "not-allowed")
  const deps = { ...world.deps, session: { exclusiveOwner: Effect.succeed("previous-process") },
    technicalSelection: { ...world.deps.technicalSelection, resume: (slot: InstallationSlot) => Effect.succeed(slot) } }
  await Effect.runPromise(recoverSelections(deps, world.selected.key.area, claims))
  assert.equal(world.rejects(), 1)
  const receipt = world.slot().receipts.at(-1)
  assert.equal(receipt?.status, "rejected")
  if (receipt?.status === "rejected") assert.equal(receipt.reason, "not-allowed")
  assert.equal(claims.size, 0)
  assert.equal(world.slot().installation, world.selected)
})

test("a settled original publisher restores only its exact canonical committed selection, without another publication", async () => {
  const world = fixture(true), claims = new Map()
  settledRecovery(claims, world.slot())
  const next = { ...world.selected, generationId: world.pending.request.candidate.generationId,
    digest: world.pending.request.candidate.closureId, data: world.pending.target!.data, headRevision: "committed-head" }
  world.commitBeforeRead(next)
  let restored = 0
  const deps = { ...world.deps, restoreCommitted: (selected: typeof next) => Effect.sync(() => {
    restored += 1; assert.equal(selected.generationId, next.generationId); assert.equal(selected.data, next.data)
  }) }
  assert.deepEqual(await Effect.runPromise(recoverSelections(deps, next.key.area, claims)), [])
  assert.equal(restored, 1)
  assert.equal(world.rejects(), 0)
  assert.equal(claims.size, 0)
  const other = fixture(true), oldClaim = new Map()
  settledRecovery(oldClaim, other.slot())
  other.commitBeforeRead(next)
  other.replaceInstallation({ ...next, generationId: "newer-selection", headRevision: "newer-head", data: "newer-data" })
  assert.deepEqual(await Effect.runPromise(recoverSelections({ ...other.deps, restoreCommitted: () => Effect.die("cannot revive superseded selection") }, next.key.area, oldClaim)), [])
  assert.equal(oldClaim.size, 0)
})


test("a lost resume acknowledgement retains exact exclusion evidence for the next maintenance pass", async () => {
  const world = fixture(), claims = new Map()
  let fail = true
  const nativeResume = world.deps.technicalSelection.resume
  const deps = { ...world.deps, technicalSelection: { ...world.deps.technicalSelection,
    resume: (slot: InstallationSlot) => nativeResume(slot).pipe(Effect.flatMap((resumed) => {
      if (!fail) return Effect.succeed(resumed)
      fail = false
      return Effect.fail(new StorageFailed({ cause: "lost resume reply" }))
    })),
  } }
  assert.equal((await Effect.runPromise(recoverSelections(deps, world.selected.key.area, claims)))[0]?.code, "pending")
  assert.equal(world.slot().pending?.owner, "current-process")
  assert.equal(claims.size, 1)
  assert.equal(world.rejects(), 0)
  const next = await Effect.runPromise(recoverSelections(deps, world.selected.key.area, claims))
  assert.equal(world.rejects(), 1)
  assert.equal(next[0]?.code, "recovery-required")
  assert.equal(claims.size, 0)
})
