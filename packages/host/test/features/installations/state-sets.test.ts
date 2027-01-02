import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber, Scope, Exit } from "effect"
import { TestClock } from "effect/testing"
import { InvalidValue } from "../../../src/features/installations/contracts/errors.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { recordKey, stateRecordKey } from "../../../src/features/installations/domain/record-key.ts"
import type { StageRequest, StateRecord, StateSetWriter } from "../../../src/features/installations/contracts/state-sets.ts"
import { installation, manifest, withFeature } from "./support.ts"
import { committedOf, draftOf } from "./selection-support.ts"

const key = { area: "team", plugin: "acme/notes" }
const ref = { key, state: "acme/notes/count", subject: { kind: "person" as const, id: "alice" } }
const row: StateRecord = { state: ref.state, owner: "person:alice", item: "", value: 7, activity: "a", madeFrom: "before" }
const nextManifest = { ...manifest, version: "2.0.0" }

test("set reads are stored-only, preserve lineage, and refuse corrupt rows with the exact key", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    assert.deepEqual(yield* sets.read(key, created.data), [])
    const at = stateRecordKey(key, created.data, row.state, row)
    yield* Effect.promise(() => storage.save({ kind: "state", key: at, expected: "absent", value: { value: 7, activity: "a", madeFrom: "before" } }))
    assert.deepEqual(yield* sets.read(key, created.data), [row])
    yield* Effect.promise(() => storage.save({ kind: "state", key: at, expected: 1, value: {} }))
    const failure = yield* Effect.flip(sets.read(key, created.data))
    assert.match(String(failure.cause), new RegExp(at.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }))
})

test("keepOnly rechecks current ownership and distinguishes set 1 from set 10", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    for (const set of [created.data, "1", "10"]) yield* Effect.promise(() => storage.save({
      kind: "state", key: stateRecordKey(key, set, row.state, row), expected: "absent", value: { value: 7, activity: "a" },
    }))
    yield* sets.keepOnly(key, ["1"])
    yield* sets.keepOnly(key, ["1"])
    assert.equal((yield* sets.read(key, "1")).length, 1)
    assert.equal((yield* sets.read(key, "10")).length, 0)
    assert.equal((yield* sets.read(key, created.data)).length, 1, "stale caller list never deletes selected data")
  }))
})

test("a runtime scope protects an otherwise unowned set until actual retirement", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets, archive }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    yield* archive.saveManifest(key.area, "sha256:runtime", manifest)
    const scope = yield* Scope.make()
    yield* Scope.provide(sets.retain(key, "runtime", "sha256:runtime"), scope)
    yield* Effect.promise(() => storage.save({ kind: "state", key: stateRecordKey(key, "runtime", row.state, row), expected: "absent", value: { value: 7, activity: "a" } }))
    yield* sets.keepOnly(key, [])
    assert.equal((yield* sets.read(key, "runtime")).length, 1)
    yield* Scope.close(scope, Exit.void)
    yield* sets.keepOnly(key, [])
    assert.equal((yield* sets.read(key, "runtime")).length, 0)
  }))
})

test("stage accepts only its reserved target, closes escaped writers, and clears madeFrom on equal plugin writes", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets, archive, states }) => Effect.gen(function* () {
    const original = yield* installations.create(installation(key.plugin), manifest)
    const seen = yield* installations.observe(key)
    const draft = draftOf(seen, "next")
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    const reserved = yield* installations.reserve(seen, draft)
    const target = { key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }
    let escaped: StateSetWriter | undefined
    yield* sets.stage(target, writer => Effect.gen(function* () { escaped = writer; yield* writer.write({ ...row, madeFrom: original.data }) }))
    assert.ok(escaped !== undefined)
    const failure = yield* Effect.flip(escaped.write(row))
    assert.equal(failure._tag, "StorageFailed")
    const bad = yield* Effect.flip(sets.stage({ ...target, set: original.data }, () => Effect.void))
    assert.equal(bad._tag, "StorageFailed")
    const beforeReplay = yield* sets.read(key, target.set)
    const replay = yield* Effect.flip(sets.stage(target, writer => writer.write({ ...row, value: 99 })))
    assert.equal(replay._tag, "StorageFailed")
    assert.deepEqual(yield* sets.read(key, target.set), beforeReplay)
    const published = yield* installations.complete(yield* installations.observe(key), committedOf(reserved))
    assert.equal(published.installation?.data, target.set)
    assert.equal((yield* states.read(ref)).value, 7)
    yield* states.write(ref, { value: 7, activity: "equal" })
    assert.equal((yield* sets.read(key, target.set))[0]?.madeFrom, undefined)
    assert.deepEqual(yield* sets.read(key, original.data), [])
  }))
})

test("a failed stage preserves the original failure and the pending cleanup obligation", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, sets, archive }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const draft = draftOf(yield* installations.observe(key), "failed")
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    const reserved = yield* installations.reserve(yield* installations.observe(key), draft)
    const target = { key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }
    const failure = yield* Effect.flip(sets.stage(target, writer => Effect.andThen(writer.write(row), Effect.fail("original-step-failure"))))
    assert.equal(failure, "original-step-failure")
    yield* sets.keepOnly(key, [])
    assert.equal((yield* sets.read(key, target.set)).length, 1, "a pending publication can still select the target")
    const pending = reserved.pending!
    yield* installations.complete(yield* installations.observe(key), { receipt: { status: "rejected", reason: "migration-failed", binding: pending.binding, payload: pending.payload, installationId: pending.installationId, request: pending.request, previousHead: pending.request.expectedHead! } })
    for (const one of yield* sets.pendingCleanup(key.area)) yield* sets.cleanupRejected(one.key, one.target, () => Effect.void)
    assert.equal((yield* sets.read(key, target.set)).length, 0)
  }))
})

test("archive preserves absolute keep instants and refuses a stale lifetime removal", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, archive }) => Effect.gen(function* () {
    const current = yield* installations.create(installation(key.plugin), manifest)
    const kept = { key, version: current.version, digest: current.digest, source: current.source, data: current.data, generation: current.generation, installationId: current.installationId, revision: 0, removedAt: 100 }
    yield* archive.put(kept, undefined)
    const stored = (yield* archive.get(key))!
    yield* installations.remove(key, current.revision)
    assert.equal((yield* archive.get(key))?.expiresAt, undefined)
    const changedDefault = yield* Effect.flip(archive.put({ ...stored, expiresAt: 200 }, stored.revision))
    assert.equal(changedDefault._tag, "RevisionChanged")
    const stale = yield* Effect.flip(archive.remove(key, "another-lifetime", stored.revision))
    assert.equal(stale._tag, "RevisionChanged")
    assert.equal((yield* archive.get(key))?.removedAt, 100)
    assert.ok(yield* Effect.promise(() => storage.read("manifest", recordKey(key.area, current.digest))))
  }))
})

test("a generation-bound write cannot bind a replacement installation and authorization refuses before storage", async () => {
  const inner = createMemoryStorage()
  let effects = 0
  const storage = { ...inner, save: async (record: Parameters<typeof inner.save>[0]) => {
    if (record.kind === "state") effects += 1
    return inner.save(record)
  } }
  await withFeature(storage, ({ installations, states }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    const { ref: bound } = yield* states.resolve(ref)
    assert.equal(bound.installation.installationId, first.installationId)
    yield* states.write(bound, { value: 1, activity: "accepted" })
    yield* installations.remove(key, first.revision)
    const replacement = yield* installations.create(installation(key.plugin), manifest)
    const staleBinding = yield* Effect.flip(states.resolve(bound))
    assert.equal(staleBinding._tag, "InvalidValue")
    const stale = yield* Effect.flip(states.write(bound, { value: 9, activity: "late" }))
    assert.equal(stale._tag, "InvalidValue")
    assert.equal(effects, 1)
    assert.equal((yield* states.read(ref)).value, 0)
    const live = { ...ref, installation: { installationId: replacement.installationId, generationId: replacement.generationId, data: replacement.data } }
    const refused = yield* Effect.flip(states.write(live, { value: 4, activity: "denied", authorize: () => Effect.fail(new InvalidValue({ target: ref.state, problems: ["no right"] })) }))
    assert.equal(refused._tag, "InvalidValue")
    assert.equal(effects, 1)
    yield* states.write(live, { value: 2, activity: "fresh", authorize: () => Effect.void })
    assert.equal(effects, 2)
  }))
})

test("a same-data generation switch refuses the retired generation binding and lets the new one write", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations, states, archive }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    const { ref: bound } = yield* states.resolve(ref)
    yield* states.write(bound, { value: 1, activity: "old-generation" })
    const slot = yield* installations.observe(key)
    const draft = draftOf(slot, "same-set")
    const sameData = { ...draft, selection: { ...draft.selection!, data: first.data }, target: { ...draft.target!, data: first.data } }
    yield* archive.saveManifest(key.area, sameData.target!.digest, nextManifest)
    const reserved = yield* installations.reserve(slot, sameData)
    const completed = yield* installations.complete(reserved, committedOf(reserved))
    assert.equal(completed.installation?.data, first.data)
    assert.notEqual(completed.installation?.generationId, first.generationId)
    const staleResolve = yield* Effect.flip(states.resolve(bound))
    assert.equal(staleResolve._tag, "InvalidValue")
    const staleWrite = yield* Effect.flip(states.write(bound, { value: 9, activity: "late" }))
    assert.equal(staleWrite._tag, "InvalidValue")
    const { ref: live } = yield* states.resolve(ref)
    assert.equal(live.installation.generationId, completed.installation!.generationId)
    yield* states.write(live, { value: 2, activity: "new-generation" })
    assert.equal((yield* states.read(ref)).value, 2)
  }))
})

test("an unsettled staging write makes publication busy without releasing its data custody", async () => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  let pending = true
  const storage = { ...inner, save: async (record: Parameters<typeof inner.save>[0]) => {
    if (pending && record.kind === "state") { pending = false; entered.resolve(); await released.promise }
    return inner.save(record)
  } }
  await withFeature(storage, ({ installations, sets, archive }) => Effect.provide(Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const seen = yield* installations.observe(key)
    const draft = draftOf(seen, "slow")
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    const reserved = yield* installations.reserve(seen, draft)
    const staging = yield* Effect.forkChild(sets.stage({ key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }, writer => writer.write(row)))
    yield* Effect.promise(() => entered.promise)
    const current = yield* installations.observe(key)
    const publication = yield* Effect.forkChild(Effect.flip(installations.complete(current, committedOf(reserved))), { startImmediately: true })
    yield* TestClock.adjust("10 seconds")
    const busy = yield* Fiber.join(publication)
    assert.equal(busy._tag, "StorageFailed")
    assert.deepEqual(busy._tag === "StorageFailed" && busy.cause, { code: "owner-busy", target: key.plugin })
    assert.equal((yield* installations.observe(key)).pending?.request.attemptId, draft.request.attemptId)
    released.resolve()
    yield* Fiber.join(staging)
    yield* sets.keepOnly(key, [])
    assert.equal((yield* sets.read(key, draft.target!.data)).length, 1)
  }), TestClock.layer()))
})

test("object changes refresh inventory after staged writers settle", async () => {
  for (const rename of [false, true]) {
    const inner = createMemoryStorage()
    const listed = Promise.withResolvers<void>()
    const entered = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const storage = { ...inner, list: async (kind: Parameters<typeof inner.list>[0], range: Parameters<typeof inner.list>[1]) => {
      const rows = await inner.list(kind, range)
      if (kind === "state" && range.from === recordKey(key.area)) listed.resolve()
      return rows
    } }
    await withFeature(storage, ({ installations, sets, archive, states }) => Effect.gen(function* () {
      yield* installations.create(installation(key.plugin), manifest)
      const seen = yield* installations.observe(key)
      const draft = draftOf(seen, "object")
      yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
      yield* installations.reserve(seen, draft)
      const target = { key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }
      const staging = yield* Effect.forkChild(sets.stage(target, writer => Effect.gen(function* () {
        entered.resolve()
        yield* Effect.promise(() => release.promise)
        yield* writer.write({ state: "acme/notes/tally", owner: 'acme/thing:["p1"]', item: '{"id":"p1"}', value: 7, activity: "a" })
      })))
      yield* Effect.promise(() => entered.promise)
      const moving = yield* Effect.forkChild(states.moveObject(key.area, { type: "acme/thing", id: ["p1"] }, rename ? { type: "acme/thing", id: ["p2"] } : undefined))
      yield* Effect.promise(() => listed.promise)
      release.resolve()
      yield* Fiber.join(staging)
      yield* Fiber.join(moving)
      const stored = yield* sets.read(key, target.set)
      assert.equal(stored.length, rename ? 1 : 0)
      if (rename) assert.equal(stored[0]?.owner, 'acme/thing:["p2"]')
    }))
  }
})

test("successful and empty staging cannot be replayed before publication or after restart", async () => {
  const backing = createMemoryStorageBacking()
  let request: StageRequest | undefined
  await withFeature(createMemoryStorage(backing), ({ installations, sets, archive }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const seen = yield* installations.observe(key)
    const draft = draftOf(seen, "once")
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    yield* installations.reserve(seen, draft)
    request = { key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }
    yield* sets.stage(request, () => Effect.void)
    let ran = false
    const refusal = yield* Effect.flip(sets.stage(request, () => Effect.sync(() => { ran = true })))
    assert.equal(refusal._tag, "StorageFailed")
    assert.equal(ran, false)
    assert.equal((yield* installations.observe(key)).pending?.stageClaimed, true)
  }))
  const target = request
  assert.ok(target !== undefined)
  await withFeature(createMemoryStorage(backing), ({ installations, sets }) => Effect.gen(function* () {
    yield* installations.resume(yield* installations.observe(key))
    let ran = false
    const refusal = yield* Effect.flip(sets.stage(target, writer => Effect.gen(function* () {
      ran = true
      yield* writer.write(row)
      return yield* Effect.fail("partial-replay")
    })))
    assert.ok(typeof refusal === "object" && refusal !== null)
    assert.equal(refusal._tag, "StorageFailed")
    assert.equal(ran, false)
    assert.deepEqual(yield* sets.read(key, target.set), [])
  }))
})

test("exact generation invalidation detaches old watchers and preserves successor subscriptions", async () => {
  await withFeature(createMemoryStorage(), ({ installations, archive, states }) => Effect.scoped(Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    let oldCalls = 0
    let newCalls = 0
    const oldWatch = yield* states.watch(ref, () => { oldCalls += 1 })
    const seen = yield* installations.observe(key)
    const original = draftOf(seen, "watch")
    const draft = { ...original, selection: { ...original.selection!, data: first.data }, target: { ...original.target!, data: first.data } }
    yield* archive.saveManifest(key.area, draft.target.digest, nextManifest)
    const reserved = yield* installations.reserve(seen, draft)
    yield* installations.complete(reserved, committedOf(reserved))
    const newWatch = yield* states.watch(ref, () => { newCalls += 1 })
    const old = { key, installationId: first.installationId, generationId: first.generationId, data: first.data }
    yield* states.invalidate(old)
    yield* states.write(ref, { value: 3, activity: "new" })
    assert.deepEqual([oldCalls, newCalls, newWatch.read().value], [0, 1, 3])
    assert.throws(() => oldWatch.read(), error => error instanceof InvalidValue && error.problems.includes("watch closed"))
    yield* states.invalidate(old)
    yield* states.write(ref, { value: 4, activity: "still-new" })
    assert.deepEqual([oldCalls, newCalls, newWatch.read().value], [0, 2, 4])
  })))
})
