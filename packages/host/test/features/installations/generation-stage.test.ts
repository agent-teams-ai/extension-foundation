import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { nextGenerationId } from "../../../src/features/installations/domain/generation.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { freshIdentity, selectionPayload } from "../../../src/features/installations/adapters/identity.ts"
import { failures } from "../../../src/features/installations/composition/failures.ts"
import { claimStage } from "../../../src/features/installations/application/use-cases/claim-stage.ts"
import { SelectionBlocked } from "../../../src/features/installations/contracts/errors.ts"
import { jsonCopy } from "../../../src/features/installations/domain/json.ts"
import { committedOf, draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }

test("A(gA) to B(gB) cannot select gA again after restart; rejected counters and vacancy survive", async () => {
  const backing = createMemoryStorageBacking()
  let oldGeneration = ""
  let domain = ""
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const first = yield* installations.create(installation(key.plugin), manifest)
    oldGeneration = first.generationId
    domain = first.domainId
    const slot = yield* installations.observe(key)
    const reserved = yield* installations.reserve(slot, draftOf(slot, "B"))
    assert.equal(reserved.generationSequence, 2)
    yield* installations.complete(reserved, committedOf(reserved))
  }))
  await withFeature(createMemoryStorage(backing), ({ installations }) => Effect.gen(function* () {
    const source = yield* installations.observe(key)
    assert.equal(source.domainId, domain)
    assert.equal(source.generationSequence, 2)
    const draft = draftOf(source, "C")
    assert.equal((yield* Effect.flip(installations.reserve(source, { ...draft,
      request: { ...draft.request, candidate: { ...draft.request.candidate, generationId: oldGeneration } },
      selection: { ...draft.selection!, generationId: oldGeneration },
    })))._tag, "RevisionChanged")
    const reserved = yield* installations.reserve(source, draft)
    const pending = reserved.pending!
    assert.equal((yield* installations.reserve(source, draft)).generationSequence, 3)
    const rejected = yield* installations.complete(reserved, { receipt: {
      status: "rejected", payload: pending.payload, request: pending.request, binding: pending.binding,
      installationId: pending.installationId, previousHead: pending.request.expectedHead!, reason: "not-selected",
    } })
    yield* installations.remove(key, rejected.revision)
    const vacant = yield* installations.observe(key)
    assert.equal(vacant.generationSequence, 3)
    const reinstalled = yield* installations.create(installation(key.plugin), manifest)
    assert.equal(reinstalled.generationId, nextGenerationId(vacant))
    assert.equal(reinstalled.generationSequence, 4)
  }))
})

test("counter exhaustion refuses acceptance without wrapping", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: created.revision,
      value: jsonCopy({ ...created, revision: undefined, generationSequence: Number.MAX_SAFE_INTEGER }) }))
    const full = yield* installations.observe(key)
    assert.equal(nextGenerationId(full), undefined)
    assert.equal((yield* Effect.flip(installations.reserve(full, draftOf(full, "no-room"))))._tag, "SelectionBlocked")
    assert.equal((yield* installations.observe(key)).generationSequence, Number.MAX_SAFE_INTEGER)
  }))
})

test("staging claim is one-time even after restart and does not clear partial target data", async () => {
  const backing = createMemoryStorageBacking()
  let attemptId = ""
  let set = ""
  let digest = ""
  const stage = (storage: ReturnType<typeof createMemoryStorage>, request: { attemptId: string; set: string; digest: string }) => Effect.gen(function* () {
    const { owner } = yield* Effect.promise(() => storage.installationSlots.session())
    yield* claimStage({ storage, failures, owner, fresh: freshIdentity, payload: selectionPayload,
      blocked: (reason, operations) => new SelectionBlocked({ reason, operations }),
    }, key, request)
  })
  const first = createMemoryStorage(backing)
  await withFeature(first, ({ installations }) => Effect.gen(function* () {
    const slot = yield* installations.observe(key)
    const reserved = yield* installations.reserve(slot, draftOf(slot, "stage"))
    const pending = reserved.pending!
    attemptId = pending.request.attemptId; set = pending.selection!.data; digest = pending.selection!.digest
    yield* stage(first, { attemptId, set, digest })
    yield* Effect.promise(() => first.save({ kind: "state", key: "partial/", value: "kept", expected: "absent" }))
    assert.equal((yield* Effect.flip(stage(first, { attemptId, set, digest })))._tag, "RevisionChanged")
  }))
  const second = createMemoryStorage(backing)
  await withFeature(second, ({ installations }) => Effect.gen(function* () {
    const observed = yield* installations.observe(key)
    yield* installations.resume(observed)
    assert.equal((yield* Effect.flip(stage(second, { attemptId, set, digest })))._tag, "RevisionChanged")
    assert.equal((yield* Effect.promise(() => second.read("state", "partial/")))?.value, "kept")
  }))
})
