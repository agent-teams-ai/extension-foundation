import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Fiber, Scope } from "effect"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { jsonCopy } from "../../../src/features/installations/domain/json.ts"
import { recordKey, stateRecordKey } from "../../../src/features/installations/domain/record-key.ts"
import { draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const objectRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value)

const key = { area: "team", plugin: "acme/notes" }
const row = { state: "acme/notes/count", owner: "person:ann", item: "", value: 7, activity: "partial" }
const value = { value: 7, activity: "partial" }
const rejected = (pending: NonNullable<import("../../../src/features/installations/contracts/selection.ts").InstallationSlot["pending"]>) => ({ receipt: {
  status: "rejected" as const, reason: "failed", request: pending.request, binding: pending.binding, payload: pending.payload,
  installationId: pending.installationId, ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }),
} })

test("proven rejected targets survive lost replies, expiry and reopen; legacy Keep, current, archive and pending data remain", async () => {
  const backing = createMemoryStorageBacking()
  const inner = createMemoryStorage(backing)
  let failRemove = false
  let loseReject = false
  const storage = { ...inner, remove: async (...args: Parameters<typeof inner.remove>) => {
    const result = await inner.remove(...args)
    if (failRemove && args[0] === "state") { failRemove = false; throw new Error("lost removal reply") }
    return result
  }, installationSlots: { ...inner.installationSlots, compare: async (request: Parameters<typeof inner.installationSlots.compare>[0]) => {
    const result = await inner.installationSlots.compare(request)
    const raw = JSON.stringify(request.value)
    if (loseReject && raw.includes('"status":"rejected"')) { loseReject = false; throw new Error("lost rejection reply") }
    return result
  } } }
  const legacy = { area: key.area, plugin: "legacy/kept" }
  let legacySet = ""
  let target: import("../../../src/features/installations/contracts/selection.ts").CleanupTarget | undefined
  await withFeature(storage, ({ installations, sets, archive }) => Effect.gen(function* () {
    const kept = yield* installations.create(installation(legacy.plugin), { ...manifest, id: legacy.plugin })
    legacySet = kept.data
    yield* Effect.promise(() => inner.save({ kind: "state", key: stateRecordKey(legacy, kept.data, row.state, row), expected: "absent", value }))
    yield* installations.remove(legacy, kept.revision)
    const at = yield* installations.observe(key)
    const draft = draftOf(at, "partial")
    yield* installations.reserve(at, draft)
    yield* archive.saveManifest(key.area, draft.target!.digest, { ...manifest, version: "2.0.0" })
    yield* Effect.flip(sets.stage({ key, set: draft.target!.data, digest: draft.target!.digest, manifest: { ...manifest, version: "2.0.0" } }, writer => Effect.gen(function* () {
      yield* writer.write(row)
      yield* writer.write({ ...row, owner: "person:bob" })
      return yield* Effect.fail("partial")
    })))
    const current = yield* installations.observe(key)
    const receipt = rejected(current.pending!)
    loseReject = true
    assert.equal((yield* Effect.flip(installations.complete(current, receipt)))._tag, "StorageFailed")
    yield* installations.complete(current, receipt)
    const debt = yield* sets.pendingCleanup(key.area)
    assert.equal(debt.length, 1)
    target = debt[0]!.target
    failRemove = true
    assert.equal((yield* Effect.flip(sets.cleanupRejected(key, target, () => Effect.void)))._tag, "StorageFailed")
    assert.equal((yield* sets.read(key, target.data)).length, 1)
    assert.equal((yield* installations.observe(key)).cleanup?.length, 1)
  }))
  const exact = target
  assert.ok(exact !== undefined)
  const fresh = createMemoryStorage(backing)
  let loseAck = true
  const reopened = { ...fresh, installationSlots: { ...fresh.installationSlots, compare: async (request: Parameters<typeof fresh.installationSlots.compare>[0]) => {
    const saved = await fresh.installationSlots.compare(request)
    if (loseAck && !JSON.stringify(request.value).includes('"cleanup"')) { loseAck = false; throw new Error("lost cleanup acknowledgment") }
    return saved
  } } }
  await withFeature(reopened, ({ installations, sets, archive }) => Effect.gen(function* () {
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [{ key, target: exact }])
    const live = yield* installations.create(installation(key.plugin), manifest)
    yield* Effect.promise(() => reopened.save({ kind: "state", key: stateRecordKey(key, live.data, row.state, row), expected: "absent", value }))
    yield* archive.put({ key, version: live.version, digest: live.digest, source: live.source, data: "archive-set", generation: live.generation, installationId: live.installationId, revision: 0, removedAt: 1 }, undefined)
    yield* Effect.promise(() => reopened.save({ kind: "state", key: stateRecordKey(key, "archive-set", row.state, row), expected: "absent", value }))
    const next = yield* installations.observe(key)
    const pending = yield* installations.reserve(next, draftOf(next, "newer"))
    yield* Effect.promise(() => reopened.save({ kind: "state", key: stateRecordKey(key, pending.pending!.selection!.data, row.state, row), expected: "absent", value }))
    const scope = yield* Scope.make()
    yield* Scope.provide(sets.retain(key, exact.data, exact.digest), scope)
    const protectedFailure = yield* Effect.flip(sets.cleanupRejected(key, exact, () => Effect.void))
    assert.deepEqual(protectedFailure.cause, { code: "cleanup-protected", target: key.plugin })
    yield* Scope.close(scope, Exit.void)
    assert.equal((yield* Effect.flip(sets.cleanupRejected(key, { ...exact, digest: "wrong" }, () => Effect.void)))._tag, "StorageFailed")
    assert.equal((yield* Effect.flip(sets.cleanupRejected(key, exact, () => Effect.void)))._tag, "StorageFailed")
    yield* sets.cleanupRejected(key, exact, () => Effect.void)
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [])
    assert.deepEqual(yield* sets.read(key, exact.data), [])
    for (const [owner, data] of [[legacy, legacySet], [key, live.data], [key, "archive-set"], [key, pending.pending!.selection!.data]] as const) assert.equal((yield* sets.read(owner, data)).length, 1)
  }))
})

test("unclaimed and shared source rejection never mint a deletion obligation", async () => {
  await withFeature(createMemoryStorage(), ({ installations, sets }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    const at = yield* installations.observe(key)
    const draft = draftOf(at, "shared")
    const reserved = yield* installations.reserve(at, { ...draft, selection: { ...draft.selection!, data: created.data }, target: { ...draft.target!, data: created.data } })
    yield* installations.complete(reserved, rejected(reserved.pending!))
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [])
  }))
})

test("cleanup debt is not pruned on a new acceptance and corrupt provenance refuses discovery", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets }) => Effect.gen(function* () {
    yield* installations.observe(key)
    const at = recordKey(key.area, key.plugin)
    const raw = (yield* Effect.promise(() => storage.read("installation", at)))!
    const rawValue = raw.value
    assert.ok(objectRecord(rawValue))
    const cleanup = { attemptId: "old", installationId: "old", data: "unconfirmed-target", digest: "sha256:old" }
    yield* Effect.promise(() => storage.save({ kind: "installation", key: at, expected: raw.revision, value: jsonCopy({ ...rawValue, cleanup: [cleanup] }) }))
    const current = yield* installations.observe(key)
    const accepted = yield* installations.reserve(current, draftOf(current, "after-expiry"))
    assert.deepEqual(accepted.cleanup, [cleanup])
    const stored = (yield* Effect.promise(() => storage.read("installation", at)))!
    const storedValue = stored.value
    assert.ok(objectRecord(storedValue))
    yield* Effect.promise(() => storage.save({ kind: "installation", key: at, expected: stored.revision, value: jsonCopy({ ...storedValue, cleanup: [{ ...cleanup, arbitrary: true }] }) }))
    assert.equal((yield* Effect.flip(sets.pendingCleanup(key.area)))._tag, "StorageFailed")
  }))
})


test("new reservation cannot consume space reserved for an unacknowledged cleanup target", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    yield* installations.observe(key)
    const at = recordKey(key.area, key.plugin)
    const raw = (yield* Effect.promise(() => storage.read("installation", at)))!
    const rawValue = raw.value
    assert.ok(objectRecord(rawValue))
    const cleanup = Array.from({ length: 1000 }, (_, n) => ({ attemptId: `attempt:${n}`, installationId: "lifetime", data: `set:${n}`, digest: "sha256:debt" }))
    yield* Effect.promise(() => storage.save({ kind: "installation", key: at, expected: raw.revision, value: jsonCopy({ ...rawValue, cleanup }) }))
    const full = yield* installations.observe(key)
    const refused = yield* Effect.flip(installations.reserve(full, draftOf(full, "over-capacity")))
    assert.equal(refused._tag, "SelectionBlocked")
    assert.deepEqual((yield* installations.observe(key)).cleanup, cleanup)
  }))
})


test("cleanup admission captures mutable caller facts and retains the canonical runtime-protected target through awaits", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let armed = false
  let reads = 0
  const storage = { ...inner, read: async (...args: Parameters<typeof inner.read>) => {
    const found = await inner.read(...args)
    if (armed && args[0] === "installation" && args[1] === recordKey(key.area, key.plugin) && ++reads === 2) {
      entered.resolve()
      await release.promise
    }
    return found
  } }
  await withFeature(storage, ({ installations, sets, archive }) => Effect.gen(function* () {
    const empty = yield* installations.observe(key)
    const draft = draftOf(empty, "mutable-cleanup")
    yield* installations.reserve(empty, draft)
    const nextManifest = { ...manifest, version: "2.0.0" }
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    yield* Effect.flip(sets.stage({ key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }, writer =>
      Effect.andThen(writer.write(row), Effect.fail("partial"))))
    const current = yield* installations.observe(key)
    yield* installations.complete(current, rejected(current.pending!))
    const exact = (yield* sets.pendingCleanup(key.area))[0]!.target
    const legacy = { area: key.area, plugin: "legacy/kept" }
    yield* Effect.promise(() => inner.save({ kind: "state", key: stateRecordKey(legacy, "kept", row.state, row), expected: "absent", value }))
    const scope = yield* Scope.make()
    yield* Scope.provide(sets.retain(key, exact.data, exact.digest), scope)
    const movingKey = { ...key }
    const movingTarget = { ...exact }
    armed = true
    const cleanup = yield* Effect.forkChild(Effect.flip(sets.cleanupRejected(movingKey, movingTarget, () => Effect.void)))
    yield* Effect.promise(() => entered.promise)
    movingTarget.data = "other-unheld"
    movingTarget.attemptId = "other-attempt"
    movingTarget.digest = "sha256:other"
    movingTarget.installationId = "other-lifetime"
    movingKey.plugin = legacy.plugin
    movingKey.area = "elsewhere"
    release.resolve()
    const denied = yield* Fiber.join(cleanup)
    assert.deepEqual(denied.cause, { code: "cleanup-protected", target: key.plugin })
    assert.equal((yield* sets.read(key, exact.data)).length, 1)
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [{ key, target: exact }])
    yield* Scope.close(scope, Exit.void)
    yield* sets.cleanupRejected(key, exact, () => Effect.void)
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [])
    assert.deepEqual(yield* sets.read(key, exact.data), [])
    assert.equal((yield* sets.read(legacy, "kept")).length, 1)
  }))
})
