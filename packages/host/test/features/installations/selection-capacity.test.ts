import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { jsonCopy } from "../../../src/features/installations/domain/json.ts"
import { selectionLimits } from "../../../src/features/installations/domain/selection-record.ts"
import { committedOf, draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }

test("five owed outcomes remain queryable and another reservation cannot evict any of them", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    for (const name of ["B", "C", "D", "E", "F"]) {
      const source = yield* installations.observe(key)
      const reserved = yield* installations.reserve(source, draftOf(source, name))
      yield* installations.complete(reserved, committedOf(reserved))
    }
    const current = yield* installations.observe(key)
    assert.equal(current.receipts.length, 5)
    for (const name of ["B", "C", "D", "E", "F"]) {
      assert.equal((yield* installations.outcome(key, `operation:${name}`))?.request.attemptId, `attempt:${name}`)
    }
  }))
})

test("capacity is reserved before effects, owed results are preserved, expiry restores room", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    const now = yield* Clock.currentTimeMillis
    const source = yield* installations.observe(key)
    const request = draftOf(source, "template").request
    const receipts = Array.from({ length: selectionLimits.outcomes }, (_, n) => ({
      status: "rejected", payload: "a".repeat(64), installationId: created.installationId, reason: "not-selected",
      binding: { operation: `old:${n}`, by: { kind: "person", id: "ann" }, action: "install", choice: "keep", acceptedAt: now, expiresAt: now + selectionLimits.replayMs },
      request: { ...request, attemptId: `old-attempt:${n}`, candidate: { ...request.candidate, generationId: `old-generation:${n}` }, expectedHead: undefined },
    }))
    yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: created.revision,
      value: jsonCopy({ ...created, revision: undefined, receipts }) }))
    const full = yield* installations.observe(key)
    const blocked = yield* Effect.flip(installations.reserve(full, draftOf(full, "next")))
    assert.equal(blocked._tag, "SelectionBlocked")
    if (blocked._tag === "SelectionBlocked") {
      assert.equal(blocked.reason, "capacity")
      assert.equal(blocked.operations.length, selectionLimits.outcomes)
    }
    assert.equal((yield* installations.observe(key)).receipts.length, selectionLimits.outcomes)
    yield* TestClock.adjust("24 hours")
    const expired = yield* installations.observe(key)
    const reserved = yield* installations.reserve(expired, draftOf(expired, "next"))
    assert.equal(reserved.receipts.length, 0)
    assert.equal(reserved.pending!.request.attemptId, "attempt:next")
  }).pipe(Effect.provide(TestClock.layer())))
})

test("a first-install rejection remains recoverable without selecting an installation", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const vacant = yield* installations.observe(key)
    const reserved = yield* installations.reserve(vacant, draftOf(vacant, "first"))
    const pending = reserved.pending!
    yield* installations.complete(reserved, { receipt: {
      status: "rejected", payload: pending.payload, installationId: pending.installationId, request: pending.request, binding: pending.binding, reason: "preparation-failed",
    } })
    assert.equal(yield* installations.get(key), undefined)
    const outcome = yield* installations.outcome(key, pending.binding.operation)
    assert.equal(outcome !== undefined && "status" in outcome ? outcome.status : "pending", "rejected")
    assert.deepEqual((yield* installations.list(key.area)).items, [])
  }))
})
