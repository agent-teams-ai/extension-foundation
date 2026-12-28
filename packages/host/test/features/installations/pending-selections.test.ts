import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { PendingInstallation } from "../../../src/features/installations/contracts/selection.ts"
import { recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"
import { committedOf, draftOf } from "./selection-support.ts"

const area = "team"
const vacant = { area, plugin: "bob/new" }

test("passive discovery includes active and vacant pending owners and preserves the original request on restart", async () => {
  const backing = createMemoryStorageBacking()
  const inner = createMemoryStorage(backing)
  const calls = { observes: 0, compares: 0, saves: 0 }
  const storage = { ...inner, installationSlots: { ...inner.installationSlots,
    observe: (...args: Parameters<typeof inner.installationSlots.observe>) => { calls.observes += 1; return inner.installationSlots.observe(...args) },
    compare: (...args: Parameters<typeof inner.installationSlots.compare>) => { calls.compares += 1; return inner.installationSlots.compare(...args) },
  }, save: (...args: Parameters<typeof inner.save>) => { calls.saves += 1; return inner.save(...args) } }
  let remembered: PendingInstallation | undefined
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const active = yield* installations.create(installation("acme/notes"), manifest)
    const current = yield* installations.observe(active.key)
    yield* installations.reserve(current, draftOf(current, "update"))
    const absent = yield* installations.observe(vacant)
    yield* installations.reserve(absent, draftOf(absent, "install"))
    yield* installations.observe({ area, plugin: "idle/empty" })
    const elsewhere = yield* installations.observe({ area: "other", plugin: "cara/new" })
    yield* installations.reserve(elsewhere, draftOf(elsewhere, "elsewhere"))
    const before = { ...calls }
    const found = yield* installations.pending(area)
    assert.deepEqual(found.map(one => one.key.plugin), ["acme/notes", "bob/new"])
    assert.equal((yield* installations.list(area)).items.length, 1, "ordinary installation listings keep their previous meaning")
    assert.equal((yield* installations.pending("other")).length, 1)
    assert.deepEqual(calls, before, "discovery never observes/materializes, claims, or writes a slot")
    assert.ok(Object.isFrozen(found) && Object.isFrozen(found[0]?.pending))
    remembered = found.find(one => one.key.plugin === vacant.plugin)
  }))
  const original = remembered
  assert.ok(original !== undefined)
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const found = (yield* installations.pending(area)).find(one => one.key.plugin === vacant.plugin)
    assert.ok(found !== undefined)
    assert.deepEqual(found.pending, original.pending)
    const observed = yield* installations.observe(found.key)
    const resumed = yield* installations.resume(observed)
    assert.deepEqual(resumed.pending?.request, original.pending.request)
    assert.deepEqual(resumed.pending?.binding, original.pending.binding)
    assert.equal(resumed.pending?.payload, original.pending.payload)
    assert.equal((yield* Effect.flip(installations.complete(observed, committedOf(resumed))))._tag, "RevisionChanged")
    yield* installations.complete(resumed, committedOf(resumed))
    assert.equal((yield* installations.pending(area)).some(one => one.key.plugin === vacant.plugin), false)
    assert.equal((yield* Effect.flip(installations.resume(resumed)))._tag, "RevisionChanged")
  }))
})

test("uncertain owner rows fail the entire pending inventory without affecting another area", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const first = yield* installations.observe(vacant)
    yield* installations.reserve(first, draftOf(first, "accepted"))
    yield* Effect.promise(() => storage.save({ kind: "installation", key: recordKey(area, "z/broken"), expected: "absent", value: {} }))
    const failure = yield* Effect.flip(installations.pending(area))
    assert.equal(failure._tag, "StorageFailed")
    assert.match(String(failure.cause), /z%2Fbroken/)
    assert.deepEqual(yield* installations.pending("other"), [])
  }))
})

test("a valid owner value cannot conceal a different persisted key", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const known = yield* installations.observe({ area, plugin: "a/known" })
    const record = yield* Effect.promise(() => storage.read("installation", recordKey(area, known.key.plugin)))
    assert.ok(record !== undefined)
    yield* Effect.promise(() => storage.save({ kind: "installation", key: recordKey(area, "z/alias"), expected: "absent", value: record.value }))
    const failure = yield* Effect.flip(installations.pending(area))
    assert.equal(failure._tag, "StorageFailed")
    assert.match(String(failure.cause), /z%2Falias/)
  }))
})
