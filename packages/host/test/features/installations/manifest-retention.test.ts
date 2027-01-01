import assert from "node:assert/strict"
import test from "node:test"
import { Cause, Effect, Exit, Fiber, Scope } from "effect"
import { TestClock } from "effect/testing"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { installation, manifest, withFeature } from "./support.ts"
import { draftOf } from "./selection-support.ts"

const area = "team"
const otherManifest = { ...manifest, id: "bob/notes" }
const orphan = "sha256:orphan"
const collector = (phase: "installation" | "manifest") => {
  const inner = createMemoryStorage()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let armed = false
  let scans = 0
  const storage = { ...inner, list: async (kind: Parameters<typeof inner.list>[0], range: Parameters<typeof inner.list>[1]) => {
    const rows = await inner.list(kind, range)
    if (kind !== "state") scans += 1
    if (armed && kind === phase && range.from === recordKey(area)) {
      armed = false
      entered.resolve()
      await release.promise
    }
    return rows
  } }
  return { storage, inner, entered: entered.promise, release: () => release.resolve(), arm: () => { armed = true }, scans: () => scans }
}
const busy = (result: Exit.Exit<unknown, unknown>) => {
  assert.ok(Exit.isFailure(result))
  const error = Cause.squash(result.cause)
  assert.ok(error instanceof StorageFailed)
  assert.deepEqual(error.cause, { code: "owner-busy", target: area })
}

test("a different-key reservation waits for the collector and times out before publication", async () => {
  const gate = collector("installation")
  await withFeature(gate.storage, ({ installations, archive, sets }) => Effect.provide(Effect.gen(function* () {
    const first = yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), otherManifest)
    const seen = yield* installations.observe(other.key)
    const draft = draftOf(seen, "manifest-race")
    gate.arm()
    yield* installations.remove(first.key, first.revision)
    const removing = yield* Effect.forkChild(archive.collectManifests(area))
    yield* Effect.promise(() => gate.entered)
    const reserving = yield* Effect.forkChild(Effect.exit(installations.reserve(seen, draft)), { startImmediately: true })
    yield* TestClock.adjust("10 seconds")
    const result = yield* Fiber.join(reserving)
    gate.release()
    yield* Fiber.join(removing)
    busy(result)
    assert.equal((yield* installations.observe(other.key)).pending, undefined)
    yield* installations.reserve(seen, draft)
    yield* archive.saveManifest(area, draft.target!.digest, { ...otherManifest, version: "2.0.0" })
    const before = gate.scans()
    yield* sets.keepOnly(other.key, [])
    assert.equal(gate.scans(), before, "settled state cleanup does not repeat area-wide scans")
    assert.equal((yield* installations.manifest(area, draft.target!.digest)).version, "2.0.0")
  }), TestClock.layer()))
})

test("a runtime hold waits after the used snapshot and refuses an unavailable manifest", async () => {
  const gate = collector("manifest")
  await withFeature(gate.storage, ({ installations, archive, sets, custody }) => Effect.provide(Effect.gen(function* () {
    const first = yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), otherManifest)
    yield* archive.saveManifest(area, orphan, otherManifest)
    gate.arm()
    yield* installations.remove(first.key, first.revision)
    const removing = yield* Effect.forkChild(archive.collectManifests(area))
    yield* Effect.promise(() => gate.entered)
    const retaining = yield* Effect.forkChild(Effect.exit(Effect.scoped(sets.retain(other.key, "unowned", orphan))), { startImmediately: true })
    yield* TestClock.adjust("10 seconds")
    const result = yield* Fiber.join(retaining)
    gate.release()
    yield* Fiber.join(removing)
    busy(result)
    assert.equal(yield* Effect.promise(() => gate.inner.read("manifest", recordKey(area, orphan))), undefined)
    const gone = yield* Effect.flip(Effect.scoped(sets.retain(other.key, "unowned", orphan)))
    assert.deepEqual(gone.cause, { code: "manifest-unavailable", target: orphan })
    assert.equal(custody.holds(area).some(hold => hold.digest === orphan), false)
  }), TestClock.layer()))
})

test("release marks one bounded maintenance obligation without collecting inside the finalizer", async () => {
  const gate = collector("manifest")
  await withFeature(gate.storage, ({ installations, archive, sets, custody }) => Effect.gen(function* () {
    const first = yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), otherManifest)
    yield* archive.saveManifest(area, orphan, otherManifest)
    const scope = yield* Scope.make()
    yield* Scope.provide(sets.retain(other.key, "unowned", orphan), scope)
    yield* installations.remove(first.key, first.revision)
    yield* archive.collectManifests(area)
    assert.equal((yield* installations.manifest(area, orphan)).id, otherManifest.id)
    yield* installations.remove(other.key, other.revision)
    yield* archive.collectManifests(area)
    const before = gate.scans()
    yield* Scope.close(scope, Exit.void)
    assert.equal(gate.scans(), before, "release performs no area scan")
    assert.ok(custody.collection(area) !== undefined)
    yield* archive.collectManifests(area)
    assert.equal(yield* Effect.promise(() => gate.inner.read("manifest", recordKey(area, orphan))), undefined)
    assert.equal(custody.collection(area), undefined)
    const settled = gate.scans()
    yield* sets.keepOnly(other.key, [])
    assert.equal(gate.scans(), settled)
  }))
})

test("a release during collection leaves debt for the next safe pass", async () => {
  const gate = collector("manifest")
  await withFeature(gate.storage, ({ installations, archive, sets, custody }) => Effect.gen(function* () {
    const first = yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), otherManifest)
    yield* archive.saveManifest(area, orphan, otherManifest)
    const scope = yield* Scope.make()
    yield* Scope.provide(sets.retain(other.key, "unowned", orphan), scope)
    gate.arm()
    yield* installations.remove(first.key, first.revision)
    const removing = yield* Effect.forkChild(archive.collectManifests(area))
    yield* Effect.promise(() => gate.entered)
    yield* Scope.close(scope, Exit.void)
    gate.release()
    yield* Fiber.join(removing)
    assert.equal((yield* installations.manifest(area, orphan)).id, otherManifest.id)
    assert.ok(custody.collection(area) !== undefined)
    yield* sets.keepOnly(other.key, [])
    assert.equal(yield* Effect.promise(() => gate.inner.read("manifest", recordKey(area, orphan))), undefined)
    assert.equal(custody.collection(area), undefined)
  }))
})

test("failed collection preserves its debt and the same pass can be retried", async () => {
  for (const mode of ["conflict", "outage"]) {
    const inner = createMemoryStorage()
    let fail = true
    const storage = { ...inner, remove: async (kind: Parameters<typeof inner.remove>[0], key: string, expected: number) => {
      if (kind === "manifest" && fail) {
        fail = false
        if (mode === "outage") throw new Error("manifest storage unavailable")
        return false
      }
      return inner.remove(kind, key, expected)
    } }
    await withFeature(storage, ({ archive, custody }) => Effect.gen(function* () {
      yield* archive.saveManifest(area, orphan, otherManifest)
      const failed = yield* Effect.flip(archive.collectManifests(area))
      assert.equal(failed._tag, "StorageFailed")
      if (mode === "conflict") assert.deepEqual(failed.cause, { code: "manifest-conflict", key: recordKey(area, orphan) })
      assert.ok(custody.collection(area) !== undefined)
      assert.ok(yield* Effect.promise(() => inner.read("manifest", recordKey(area, orphan))))
      yield* archive.collectManifests(area)
      assert.equal(custody.collection(area), undefined)
      assert.equal(yield* Effect.promise(() => inner.read("manifest", recordKey(area, orphan))), undefined)
    }))
  }
})

test("concurrent cleanup coalesces the same collection debt under the area owner", async () => {
  const gate = collector("manifest")
  await withFeature(gate.storage, ({ installations, sets }) => Effect.provide(Effect.gen(function* () {
    const first = yield* installations.create(installation("acme/notes"), manifest)
    const other = yield* installations.create(installation("bob/notes"), otherManifest)
    gate.arm()
    const collecting = yield* Effect.forkChild(sets.keepOnly(first.key, []))
    yield* Effect.promise(() => gate.entered)
    const queued = yield* Effect.forkChild(sets.keepOnly(other.key, []), { startImmediately: true })
    yield* TestClock.adjust("1 millis")
    gate.release()
    yield* Fiber.join(collecting)
    yield* Fiber.join(queued)
    assert.equal(gate.scans(), 3)
  }), TestClock.layer()))
})

test("uncertain ownership reports failure and leaves all manifests for retry", async () => {
  for (const kind of ["installation", "archive"] as const) {
    const storage = createMemoryStorage()
    await withFeature(storage, ({ installations, archive, custody }) => Effect.gen(function* () {
      yield* installations.create(installation("acme/notes"), manifest)
      yield* archive.saveManifest(area, orphan, otherManifest)
      const key = recordKey(area, "broken/plugin")
      yield* Effect.promise(() => storage.save({ kind, key, value: {}, expected: "absent" }))
      const failure = yield* Effect.flip(archive.collectManifests(area))
      assert.equal(failure._tag, "StorageFailed")
      assert.ok(custody.collection(area) !== undefined)
      assert.ok(yield* Effect.promise(() => storage.read("manifest", recordKey(area, orphan))))
      const stored = yield* Effect.promise(() => storage.read(kind, key))
      assert.ok(stored !== undefined)
      yield* Effect.promise(() => storage.remove(kind, key, stored.revision))
      yield* archive.collectManifests(area)
      assert.equal(custody.collection(area), undefined)
      assert.equal(yield* Effect.promise(() => storage.read("manifest", recordKey(area, orphan))), undefined)
    }))
  }
})

test("a clean area's direct owner removal retains debt on manifest failure", async () => {
  for (const mode of ["conflict", "outage"]) {
    const inner = createMemoryStorage()
    let armed = false
    const storage = { ...inner, remove: async (kind: Parameters<typeof inner.remove>[0], key: string, expected: number) => {
      if (armed && kind === "manifest") {
        armed = false
        if (mode === "outage") throw new Error("manifest unavailable")
        return false
      }
      return inner.remove(kind, key, expected)
    } }
    await withFeature(storage, ({ installations, archive, custody, sets }) => Effect.gen(function* () {
      const first = yield* installations.create(installation("acme/notes"), manifest)
      yield* archive.collectManifests(area)
      assert.equal(custody.collection(area), undefined)
      yield* installations.remove(first.key, first.revision)
      armed = true
      yield* Effect.flip(archive.collectManifests(area))
      assert.ok(custody.collection(area) !== undefined)
      yield* sets.keepOnly(first.key, [])
      assert.equal(custody.collection(area), undefined)
      assert.equal(yield* Effect.promise(() => inner.read("manifest", recordKey(area, first.digest))), undefined)
    }))
  }
})
