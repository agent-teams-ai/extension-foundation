import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { RejectedCleanupWitness } from "../../../src/features/installations/contracts/state-sets.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { draftOf } from "./selection-support.ts"
import { manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }
const row = { state: "acme/notes/count", owner: "person:ann", item: "", value: 7, activity: "partial" }

test("combined cleanup keeps its obligation on settings failure and acknowledges only after both owners settle", async () => {
  const inner = createMemoryStorage()
  let settingsRetired = false
  let stateRemovals = 0
  const storage = { ...inner, remove: async (...args: Parameters<typeof inner.remove>) => {
    if (args[0] === "state") {
      assert.equal(settingsRetired, true, "the required settings callback must settle before state retirement")
      stateRemovals += 1
    }
    return inner.remove(...args)
  } }
  await withFeature(storage, ({ installations, archive, sets }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    const draft = draftOf(source, "fresh-reuse")
    yield* installations.reserve(source, draft)
    const nextManifest = { ...manifest, version: "2.0.0" }
    yield* archive.saveManifest(key.area, draft.target!.digest, nextManifest)
    yield* Effect.flip(sets.stage({ key, set: draft.target!.data, digest: draft.target!.digest, manifest: nextManifest }, writer =>
      Effect.andThen(writer.write(row), Effect.fail("after-stage"))))
    const current = yield* installations.observe(key)
    const pending = current.pending!
    yield* installations.complete(current, { receipt: { status: "rejected", reason: "failed", request: pending.request,
      binding: pending.binding, payload: pending.payload, installationId: pending.installationId,
    } })
    const exact = (yield* sets.pendingCleanup(key.area))[0]!
    let escaped: RejectedCleanupWitness | undefined
    const refusal = new StorageFailed({ cause: "settings cleanup unavailable" })
    const denied = yield* Effect.flip(sets.cleanupRejected(key, exact.target, witness => Effect.gen(function* () {
      escaped = witness
      yield* witness.check
      assert.deepEqual({ key: witness.key, target: witness.target }, exact)
      assert.ok(Object.isFrozen(witness) && Object.isFrozen(witness.key) && Object.isFrozen(witness.target))
      return yield* refusal
    })))
    assert.equal(denied, refusal)
    assert.equal(stateRemovals, 0)
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [exact])
    assert.equal((yield* sets.read(key, exact.target.data)).length, 1)
    assert.ok(escaped !== undefined)
    assert.deepEqual((yield* Effect.flip(escaped.check)).cause, { code: "cleanup-witness-closed", target: key.plugin })
    yield* sets.cleanupRejected(key, exact.target, witness => Effect.gen(function* () {
      escaped = witness
      yield* witness.check
      assert.deepEqual(yield* sets.pendingCleanup(key.area), [exact], "no early acknowledgment while the settings owner is executing")
      settingsRetired = true
    }))
    assert.equal(stateRemovals, 1)
    assert.deepEqual(yield* sets.pendingCleanup(key.area), [])
    assert.deepEqual(yield* sets.read(key, exact.target.data), [])
    assert.ok(escaped !== undefined)
    assert.deepEqual((yield* Effect.flip(escaped.check)).cause, { code: "cleanup-witness-closed", target: key.plugin })
    // @ts-expect-error A combined cleanup cannot silently omit its settings retirement callback.
    if (false) sets.cleanupRejected(key, exact.target)
  }))
})
