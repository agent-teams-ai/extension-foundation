import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { jsonCopy } from "../../../src/features/installations/domain/json.ts"
import { committedOf, draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }

test("fresh selection identities survive policy saves and unknown authority fields remain corruption", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    assert.equal(first.generation, 1)
    assert.ok(first.installationId && first.generationId && first.headRevision && first.data && first.basis)
    assert.equal(new Set([first.installationId, first.generationId, first.data]).size, 3)
    const at = yield* installations.observe(key)
    const reserved = yield* installations.reserve(at, draftOf(at, "B"))
    assert.equal(reserved.basis, at.basis)
    assert.ok(reserved.revision > at.revision)
    const completed = yield* installations.complete(reserved, committedOf(reserved))
    const kept = { version: first.version, digest: first.digest, source: first.source, data: first.data, at: 0 }
    const raw = { ...completed.installation!, revision: undefined, previous: kept, later: kept }
    const written = yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: completed.revision, value: jsonCopy(raw) }))
    assert.equal(written.saved, true)
    const read = (yield* installations.get(key))!
    const disabled = yield* installations.save({ ...read, enabled: false })
    const enabled = yield* installations.save({ ...disabled, enabled: true })
    assert.equal(enabled.installationId, first.installationId)
    assert.equal(enabled.generationId, completed.installation!.generationId)
    assert.deepEqual(enabled.previous, kept)
    assert.deepEqual(enabled.later, kept)
    assert.deepEqual(enabled.receipts, completed.receipts)
    yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: enabled.revision, value: jsonCopy({ ...enabled, revision: undefined, unexpected: true }) }))
    assert.deepEqual((yield* installations.list("team")).broken, [key.plugin])
    assert.equal((yield* Effect.flip(installations.get(key)))._tag, "StorageFailed")
  }))
})

test("disable invalidates publication authority and a conditional rejection fences the late publisher", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const initial = yield* installations.observe(key)
    const reserved = yield* installations.reserve(initial, draftOf(initial, "B"))
    const commit = committedOf(reserved)
    yield* installations.save({ ...reserved.installation!, enabled: false })
    assert.equal((yield* Effect.flip(installations.complete(reserved, commit)))._tag, "RevisionChanged")
    const disabled = yield* installations.observe(key)
    assert.equal((yield* Effect.flip(installations.complete(disabled, commit)))._tag, "RevisionChanged")
    const pending = disabled.pending!
    const rejected = yield* installations.complete(disabled, { receipt: {
      status: "rejected", payload: pending.payload, request: pending.request, binding: pending.binding, installationId: pending.installationId,
      previousHead: pending.request.expectedHead!, reason: "policy-changed",
    } })
    assert.equal(rejected.installation!.enabled, false)
    assert.equal(rejected.installation!.data, initial.installation!.data)
    assert.equal((yield* Effect.flip(installations.complete(disabled, commit)))._tag, "RevisionChanged")
    assert.equal((yield* installations.outcome(key, pending.binding.operation))?.request.attemptId, pending.request.attemptId)
  }))
})

test("an accepted first-install refusal and a committed result survive vacancy and reinstall", async () => {
  const backing = createMemoryStorageBacking()
  let operation = ""
  let oldLifetime = ""
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const empty = yield* installations.observe(key)
    assert.equal(yield* installations.get(key), undefined)
    const reserved = yield* installations.reserve(empty, draftOf(empty, "first"))
    operation = reserved.pending!.binding.operation
    const selected = yield* installations.complete(reserved, committedOf(reserved))
    oldLifetime = selected.installation!.installationId
    yield* installations.remove(key, selected.revision)
    assert.equal(yield* installations.get(key), undefined)
  }))
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const outcome = yield* installations.outcome(key, operation)
    assert.equal(outcome !== undefined && "status" in outcome ? outcome.status : "pending", "committed")
    const fresh = yield* installations.create(installation(key.plugin), manifest)
    assert.notEqual(fresh.installationId, oldLifetime)
    assert.equal(fresh.generation, 1)
    assert.equal((yield* installations.outcome(key, operation))?.installationId, oldLifetime)
  }))
})

test("pending recovery changes writer custody without executing another attempt", async () => {
  const backing = createMemoryStorageBacking()
  let attempt = ""
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const empty = yield* installations.observe(key)
    const reserved = yield* installations.reserve(empty, draftOf(empty, "first"))
    attempt = reserved.pending!.request.attemptId
  }))
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const observed = yield* installations.observe(key)
    const resumed = yield* installations.resume(observed)
    assert.equal(resumed.pending!.request.attemptId, attempt)
    assert.notEqual(resumed.pending!.owner, observed.pending!.owner)
    const committed = yield* installations.complete(resumed, committedOf(resumed))
    assert.equal(committed.receipts.length, 1)
    assert.equal(committed.receipts[0]!.request.attemptId, attempt)
  }))
})

test("missing data and malformed pending authority are broken records rather than fresh defaults", async () => {
  for (const damage of ["data", "pending"]) {
    const storage = createMemoryStorage()
    await withFeature(storage, ({ installations }) => Effect.gen(function* () {
      const created = yield* installations.create(installation(key.plugin), manifest)
      const raw = damage === "data"
        ? { ...created, revision: undefined, data: undefined }
        : { ...created, revision: undefined, pending: { attemptId: "unbound", request: {}, owner: "old" } }
      yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: created.revision, value: jsonCopy(raw) }))
      assert.deepEqual((yield* installations.list("team")).broken, [key.plugin])
      assert.equal((yield* Effect.flip(installations.get(key)))._tag, "StorageFailed")
    }))
  }
})

test("completion cannot substitute artifact, data or policy after reservation", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    const reserved = yield* installations.reserve(source, draftOf(source, "exact"))
    const result = committedOf(reserved)
    for (const changed of [{ digest: "sha256:other" }, { data: "other-set" }, { enabled: false }]) {
      assert.equal((yield* Effect.flip(installations.complete(reserved, { ...result, installation: { ...result.installation, ...changed } })))._tag, "RevisionChanged")
    }
    assert.equal((yield* installations.complete(reserved, result)).installation!.data, result.installation.data)
  }))
})

test("an original receipt rejoins while another operation is pending; getters are captured once", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    const draft = draftOf(source, "one")
    let reads = 0
    const moving = { ...draft, get request() { reads += 1; return reads === 1 ? draft.request : { ...draft.request, basis: "wrong" } } }
    const first = yield* installations.reserve(source, moving)
    assert.equal(reads, 1)
    yield* installations.complete(first, committedOf(first))
    const secondSource = yield* installations.observe(key)
    const second = yield* installations.reserve(secondSource, draftOf(secondSource, "two"))
    const rejoined = yield* installations.reserve(source, draft)
    assert.equal(rejoined.pending!.request.attemptId, second.pending!.request.attemptId)
    assert.equal(rejoined.receipts[0]!.request.attemptId, first.pending!.request.attemptId)
  }))
})

test("unrelated removal retains a manifest held by an earlier version or pending target", async () => {
  for (const branch of ["previous", "later", "pending"] as const) {
    const storage = createMemoryStorage()
    await withFeature(storage, ({ installations }) => Effect.gen(function* () {
      const held = yield* installations.create(installation("acme/held"), manifest)
      const removed = yield* installations.create({ ...installation("acme/removed"), digest: "retained" }, manifest)
      if (branch === "pending") {
        const slot = yield* installations.observe(held.key)
        const draft = draftOf(slot, "target")
        yield* installations.reserve(slot, { ...draft, target: { ...draft.target!, digest: "retained" }, selection: { ...draft.selection!, digest: "retained" } })
      } else {
        yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fheld/", expected: held.revision,
          value: jsonCopy({ ...held, revision: undefined, [branch]: { version: "0", digest: "retained", source: "test", data: "old", at: 0 } }) }))
      }
      yield* installations.remove(removed.key, removed.revision)
      assert.deepEqual(yield* installations.manifest("team", "retained"), manifest)
    }))
  }
})
