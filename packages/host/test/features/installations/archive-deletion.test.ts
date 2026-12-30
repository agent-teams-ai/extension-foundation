import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { Archived } from "../../../src/features/installations/contracts/archive.ts"
import type { Installation } from "../../../src/features/installations/contracts/installations.ts"
import { recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"
import { draftOf } from "./selection-support.ts"

const key = { area: "team", plugin: "acme/notes" }
const ref = (id: string) => ({ key, state: "acme/notes/count", subject: { kind: "person" as const, id } })
const intent = { operation: "delete:one", at: 150, reason: "explicit" as const }
const archived = (value: Installation): Archived => ({ key, version: value.version, digest: value.digest, source: value.source,
  data: value.data, generation: value.generation, installationId: value.installationId, revision: 0, removedAt: 100 })

test("partial deletion survives restart, blocks reuse, and removes its archive last", async () => {
  const backing = createMemoryStorageBacking()
  const inner = createMemoryStorage(backing)
  let removed = 0
  const storage = { ...inner, remove: async (kind: Parameters<typeof inner.remove>[0], at: string, expected: number) => {
    if (kind === "state" && ++removed === 2) throw new Error("state cleanup stopped")
    return inner.remove(kind, at, expected)
  } }
  let before: Archived | undefined
  await withFeature(storage, ({ installations, archive, states, sets }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    yield* states.write(ref("alice"), { value: 7, activity: "a" })
    yield* states.write(ref("bob"), { value: 8, activity: "b" })
    yield* archive.put(archived(first), undefined)
    before = (yield* archive.get(key))!
    yield* installations.remove(key, first.revision)
    const deleting = yield* archive.beginDelete(key, { installationId: before.installationId, revision: before.revision, intent })
    const failure = yield* Effect.flip(states.removeAll(key, { installationId: deleting.installationId, archiveRevision: deleting.revision }))
    assert.equal(failure._tag, "StorageFailed")
    assert.equal((yield* sets.read(key, deleting.data)).length, 1)
    const denied = yield* Effect.flip(installations.create(installation(key.plugin), manifest))
    assert.deepEqual(denied._tag === "StorageFailed" && denied.cause, { code: "archive-deleting", target: key.plugin, installationId: deleting.installationId, operation: intent.operation })
    const slot = yield* installations.observe(key)
    const refused = yield* Effect.flip(installations.reserve(slot, draftOf(slot, "reuse")))
    assert.equal(refused._tag, "StorageFailed")
  }))
  const original = before
  assert.ok(original !== undefined)
  await withFeature(createMemoryStorage(backing), ({ archive, installations, states, sets }) => Effect.gen(function* () {
    const deleting = yield* archive.beginDelete(key, { installationId: original.installationId, revision: original.revision, intent })
    assert.deepEqual(deleting.deleting, intent)
    assert.equal(deleting.removedAt, original.removedAt)
    assert.equal(deleting.expiresAt, undefined)
    yield* states.removeAll(key, { installationId: deleting.installationId, archiveRevision: deleting.revision })
    assert.deepEqual(yield* sets.read(key, deleting.data), [])
    assert.ok(yield* archive.get(key))
    yield* archive.remove(key, deleting.installationId, deleting.revision)
    const fresh = yield* installations.create(installation(key.plugin), manifest)
    assert.notEqual(fresh.installationId, deleting.installationId)
    assert.equal((yield* states.read(ref("alice"))).value, 0)
  }))
})

test("a lost marker acknowledgement replays one exact intent without rewriting timestamps", async () => {
  const inner = createMemoryStorage()
  let writes = 0
  const storage = { ...inner, save: async (record: Parameters<typeof inner.save>[0]) => {
    const saved = await inner.save(record)
    if (record.kind === "archive" && record.value !== null && typeof record.value === "object" && "deleting" in record.value) {
      if (++writes === 1) throw new Error("archive marker reply lost")
    }
    return saved
  } }
  await withFeature(storage, ({ archive, installations }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    yield* archive.put(archived(first), undefined)
    const before = (yield* archive.get(key))!
    yield* installations.remove(key, first.revision)
    const request = { installationId: before.installationId, revision: before.revision, intent }
    assert.equal((yield* Effect.flip(archive.beginDelete(key, request)))._tag, "StorageFailed")
    const marked = yield* archive.beginDelete(key, request)
    assert.equal(writes, 1)
    assert.deepEqual((yield* archive.beginDelete(key, request)), marked)
    assert.equal((yield* Effect.flip(archive.beginDelete(key, { ...request, intent: { ...intent, at: 151 } })))._tag, "RevisionChanged")
    assert.equal((yield* Effect.flip(archive.beginDelete(key, { ...request, installationId: "another-lifetime" })))._tag, "RevisionChanged")
    assert.equal((yield* Effect.flip(archive.put({ ...before, revision: marked.revision }, marked.revision)))._tag, "StorageFailed")
  }))
})

test("live or pending owners prevent deletion and expiry never applies to indefinite keep", async () => {
  for (const finite of [false, true]) {
    await withFeature(createMemoryStorage(), ({ archive, installations, states }) => Effect.gen(function* () {
      const first = yield* installations.create(installation(key.plugin), manifest)
      yield* archive.put({ ...archived(first), ...(finite ? { expiresAt: 200 } : {}) }, undefined)
      const kept = (yield* archive.get(key))!
      const request = { installationId: kept.installationId, revision: kept.revision, intent }
      assert.equal((yield* Effect.flip(archive.beginDelete(key, request)))._tag, "RevisionChanged")
      yield* installations.remove(key, first.revision)
      const noMarker = yield* Effect.flip(states.removeAll(key, { installationId: kept.installationId, archiveRevision: kept.revision }))
      assert.equal(noMarker._tag, "StorageFailed")
      const slot = yield* installations.observe(key)
      const reserved = yield* installations.reserve(slot, draftOf(slot, "admitted-reuse"))
      assert.equal((yield* Effect.flip(archive.beginDelete(key, request)))._tag, "RevisionChanged")
      assert.equal((yield* archive.get(key))?.deleting, undefined)
      const pending = reserved.pending!
      yield* installations.complete(reserved, { receipt: { status: "rejected", reason: "cancelled", binding: pending.binding,
        payload: pending.payload, installationId: pending.installationId, request: pending.request } })
      const early = { ...request, intent: { operation: "expiry", at: 199, reason: "expired" as const } }
      assert.equal((yield* Effect.flip(archive.beginDelete(key, early)))._tag, "RevisionChanged")
      if (finite) {
        const marked = yield* archive.beginDelete(key, { ...early, intent: { ...early.intent, at: 200 } })
        assert.equal(marked.removedAt, 100)
        assert.equal(marked.expiresAt, 200)
      } else {
        assert.equal((yield* Effect.flip(archive.beginDelete(key, { ...early, intent: { ...early.intent, at: 10_000 } })))._tag, "RevisionChanged")
      }
    }))
  }
})

test("a marker CAS racing reuse serializes before the new installation admission", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const storage = { ...inner, save: async (record: Parameters<typeof inner.save>[0]) => {
    if (record.kind === "archive" && record.value !== null && typeof record.value === "object" && "deleting" in record.value) {
      entered.resolve()
      await release.promise
    }
    return inner.save(record)
  } }
  await withFeature(storage, ({ archive, installations }) => Effect.provide(Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    yield* archive.put(archived(first), undefined)
    const kept = (yield* archive.get(key))!
    yield* installations.remove(key, first.revision)
    const seen = yield* installations.observe(key)
    const deleting = yield* Effect.forkChild(archive.beginDelete(key, { installationId: kept.installationId, revision: kept.revision, intent }))
    yield* Effect.promise(() => entered.promise)
    const reusing = yield* Effect.forkChild(Effect.flip(installations.reserve(seen, draftOf(seen, "late-reuse"))), { startImmediately: true })
    yield* TestClock.adjust("1 millis")
    release.resolve()
    yield* Fiber.join(deleting)
    const denied = yield* Fiber.join(reusing)
    assert.deepEqual(denied._tag === "StorageFailed" && denied.cause, { code: "archive-deleting", target: key.plugin, installationId: kept.installationId, operation: intent.operation })
    assert.equal((yield* installations.observe(key)).pending, undefined)
  }), TestClock.layer()))
})

test("the deletion marker codec is closed and corruption is not skipped", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, archive }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    yield* archive.put(archived(first), undefined)
    const kept = (yield* archive.get(key))!
    yield* Effect.promise(() => storage.save({ kind: "archive", key: recordKey(key.area, key.plugin), expected: kept.revision, value: {
      key, version: first.version, digest: first.digest, source: first.source, data: first.data, installationId: first.installationId,
      generation: first.generation, removedAt: 100, deleting: { ...intent, extra: "refused" },
    } }))
    assert.equal((yield* Effect.flip(archive.get(key)))._tag, "StorageFailed")
    assert.equal((yield* Effect.flip(archive.list(key.area)))._tag, "StorageFailed")
  }))
})


test("an approved archive deletion leaves unmarked Keep data from an older lifetime sharing the key untouched", async () => {
  await withFeature(createMemoryStorage(), ({ installations, archive, states, sets }) => Effect.gen(function* () {
    const legacy = yield* installations.create(installation(key.plugin), manifest)
    yield* states.write(ref("alice"), { value: 41, activity: "legacy-keep" })
    yield* installations.remove(key, legacy.revision)
    assert.equal(yield* archive.get(key), undefined, "the legacy Keep path has no archive provenance")
    const current = yield* installations.create(installation(key.plugin), manifest)
    yield* states.write(ref("alice"), { value: 9, activity: "current" })
    yield* archive.put(archived(current), undefined)
    const kept = (yield* archive.get(key))!
    yield* installations.remove(key, current.revision)
    const deleting = yield* archive.beginDelete(key, { installationId: kept.installationId, revision: kept.revision, intent })
    const before = yield* sets.read(key, deleting.data)
    assert.equal((yield* Effect.flip(states.removeAll(key, { installationId: legacy.installationId, archiveRevision: deleting.revision })))._tag, "StorageFailed")
    assert.equal((yield* Effect.flip(states.removeAll(key, { installationId: deleting.installationId, archiveRevision: kept.revision })))._tag, "StorageFailed")
    assert.deepEqual(yield* sets.read(key, deleting.data), before)
    const approved = { installationId: deleting.installationId, archiveRevision: deleting.revision }
    yield* states.removeAll(key, approved)
    yield* states.removeAll(key, approved)
    assert.deepEqual(yield* sets.read(key, deleting.data), [])
    assert.equal((yield* sets.read(key, legacy.data))[0]?.value, 41)
    yield* archive.remove(key, deleting.installationId, deleting.revision)
    assert.equal((yield* Effect.flip(states.removeAll(key, approved)))._tag, "StorageFailed")
    assert.equal((yield* sets.read(key, legacy.data))[0]?.value, 41, "missing archive never falls back to a whole-plugin purge")
  }))
})
