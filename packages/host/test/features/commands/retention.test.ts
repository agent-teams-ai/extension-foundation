import assert from "node:assert/strict"
import test from "node:test"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { finishRemoval } from "../../../src/features/commands/application/use-cases/finish-removal.ts"
import { deleteArchived } from "../../../src/features/commands/application/use-cases/delete-archived.ts"
import { maintainArchives } from "../../../src/features/commands/application/use-cases/maintain-archives.ts"
import { fixture } from "./retention-support.ts"

const run = <A, E>(work: Effect.Effect<A, E>) => Effect.runPromise(work)

test("keep protects the archive before retiring work and keeps ordinary values indefinitely", async () => {
  const { ports, world, intent } = fixture()
  const result = await run(finishRemoval(ports, intent))
  assert.equal(result.selected, true)
  assert.deepEqual(world.calls, ["protect-archive", "retire-work", "retire-questions", "retire-grants", "settings:secrets", "select-vacant"])
  assert.equal(world.archive!.expiresAt, undefined)
  assert.equal(world.data, true)
  assert.equal(world.settings, true)
  assert.equal(world.slot.installation, undefined)
})

test("unsettled retirement remains pending and cannot remove data or publish vacancy", async () => {
  const { ports, world, intent } = fixture("delete")
  world.settled = false
  const result = await run(finishRemoval(ports, intent))
  assert.equal(result.selected, false)
  assert.equal(result.debts[0]!.phase, "retirement")
  assert.ok(world.archive)
  assert.ok(world.slot.pending)
  assert.equal(world.data, true)
  assert.deepEqual(world.calls, ["protect-archive", "retire-work"])
})

test("a changed retention decision and a retired lifetime refuse before effects", async () => {
  for (const changed of ["policy", "lifetime", "basis"]) {
    const { ports, world, intent } = fixture()
    const request = changed === "policy" ? { ...intent, archive: { ...intent.archive, expiresAt: 1 } } : intent
    if (changed === "basis") world.slot = { ...world.slot, basis: "changed-policy" }
    if (changed === "lifetime") world.slot = { ...world.slot, installation: { ...world.slot.installation!, installationId: "successor" } }
    const result = await run(Effect.flip(finishRemoval(ports, request)))
    assert.equal(result._tag, "RevisionChanged")
    assert.deepEqual(world.calls, [])
  }
})

test("revocation after drain remains effective before permissions or selection change", async () => {
  const { ports, world, intent } = fixture()
  world.revokeAfterRetire = true
  assert.equal((await run(Effect.flip(finishRemoval(ports, intent))))._tag, "RevisionChanged")
  assert.ok(world.slot.installation)
  assert.ok(world.archive)
  assert.deepEqual(world.calls, ["protect-archive", "retire-work"])
})

test("interrupted deletion keeps its archive obligation and retries without changing the receipt", async () => {
  const { ports, world, intent } = fixture("delete")
  let allCalls = 0
  const settings = ports.settings.retire
  const failing = { ...ports, settings: { retire: (key: Parameters<typeof settings>[0], request: Parameters<typeof settings>[1]) => {
    if (request.what === "all" && ++allCalls === 1) world.failSettings = true
    return settings(key, request)
  } } }
  const failed = await run(finishRemoval(failing, intent))
  assert.equal(failed.selected, true)
  assert.equal(failed.debts[0]!.code, "storage-failed")
  assert.equal(world.slot.receipts[0]!.status, "committed")
  const receipt = structuredClone(world.slot.receipts[0])
  assert.ok(world.archive)
  assert.equal(world.data, false)
  world.failSettings = false
  const result = await run(finishRemoval(ports, intent))
  assert.equal(result.selected, true)
  assert.equal(world.archive, undefined)
  assert.equal(world.settings, false)
  assert.deepEqual(world.slot.receipts[0], receipt)
})

test("a successor installation prevents deletion and preserves its ordinary resources", async () => {
  const { ports, world, intent } = fixture()
  await run(finishRemoval(ports, intent))
  const archived = world.archive!
  world.slot = { ...world.slot, installation: { ...intent.slot.installation!, installationId: "new" } }
  const before = [...world.calls]
  assert.equal((await run(Effect.flip(deleteArchived(ports, archived, { operation: "delete", at: 1, reason: "explicit" }))))._tag, "RevisionChanged")
  assert.deepEqual(world.calls, before)
  assert.ok(world.archive)
  assert.equal(world.data, true)
})

test("maintenance honors stored deadlines and runs collection for zero active plugins", async () => {
  await run(Effect.gen(function* () {
    const indefinite = fixture()
    yield* finishRemoval(indefinite.ports, indefinite.intent)
    yield* TestClock.adjust("40 days")
    assert.deepEqual((yield* maintainArchives(indefinite.ports, "team")).debts, [])
    assert.ok(indefinite.world.archive)
    assert.equal(indefinite.world.data, true)
    assert.equal(indefinite.world.calls.at(-1), "collect-manifests")
    const finite = fixture("keep", 4_000_000_000)
    yield* finishRemoval(finite.ports, finite.intent)
    yield* TestClock.adjust("40 days")
    assert.deepEqual((yield* maintainArchives(finite.ports, "team")).debts, [])
    assert.equal(finite.world.archive, undefined)
    const empty = fixture()
    empty.world.failCollect = true
    assert.equal((yield* maintainArchives(empty.ports, "team")).debts[0]!.phase, "manifest-collection")
    empty.world.failCollect = false
    assert.deepEqual((yield* maintainArchives(empty.ports, "team")).debts, [])
  }).pipe(Effect.provide(TestClock.layer())))
})


test("a lost deletion-intent acknowledgement resumes after restart without expiring indefinite keep", async () => {
  const first = fixture()
  await run(finishRemoval(first.ports, first.intent))
  const approved = first.world.archive!
  const intent = { operation: "explicit-delete", at: 0, reason: "explicit" as const }
  const original = first.ports.archive.beginDelete
  const lostReply = { ...first.ports, archive: { ...first.ports.archive,
    beginDelete: (...args: Parameters<typeof original>) => original(...args).pipe(
      Effect.andThen(Effect.fail(new StorageFailed({ cause: { code: "lost-marker-reply" } }))),
    ),
  } }
  assert.equal((await run(Effect.flip(deleteArchived(lostReply, approved, intent))))._tag, "StorageFailed")
  assert.equal(first.world.archive!.expiresAt, undefined)
  assert.deepEqual(first.world.archive!.deleting, intent)
  assert.equal(first.world.data, true)
  assert.equal(first.world.calls.includes("remove-data"), false)
  const restarted = fixture()
  restarted.world.slot = structuredClone(first.world.slot)
  restarted.world.archive = structuredClone(first.world.archive)
  restarted.world.data = first.world.data
  restarted.world.settings = first.world.settings
  const ports = { ...restarted.ports, newOperation: (): never => { throw new Error("cannot allocate another deletion") } }
  const result = await run(maintainArchives(ports, "team"))
  assert.deepEqual(result.debts, [])
  assert.equal(restarted.world.archive, undefined)
  assert.equal(restarted.world.data, false)
  assert.equal(restarted.world.settings, false)
})
