import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { jsonCopy } from "../../../src/features/installations/domain/json.ts"
import { jsonBytes, selectionLimits } from "../../../src/features/installations/domain/selection-record.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { committedOf, draftOf } from "./selection-support.ts"
import { installation, manifest, withFeature } from "./support.ts"

const key = { area: "team", plugin: "acme/notes" }

test("owner-issued successor bases exclude logical ABA through install and removal", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    const vacant = yield* installations.observe(key)
    const draft = draftOf(vacant, "A")
    const reserved = yield* installations.reserve(vacant, draft)
    assert.notEqual(reserved.pending!.successorBasis, vacant.basis)
    const selected = yield* installations.complete(reserved, committedOf(reserved))
    assert.equal(selected.basis, reserved.pending!.successorBasis)
    const next = draftOf(selected, "remove")
    const { selection: _selection, target: _target, ...rest } = next
    const removing = yield* installations.reserve(selected, { ...rest, binding: { ...next.binding, action: "remove" } })
    const pending = removing.pending!
    const removed = yield* installations.complete(removing, { receipt: {
      status: "committed", payload: pending.payload, binding: pending.binding, installationId: pending.installationId,
      request: pending.request, previousHead: pending.request.expectedHead!,
    } })
    assert.equal(removed.installation, undefined)
    assert.notEqual(removed.basis, selected.basis)
    assert.notEqual(removed.basis, vacant.basis)
    assert.equal((yield* Effect.flip(installations.reserve(removed, { ...draft, binding: { ...draft.binding, operation: "another" } })))._tag, "RevisionChanged")
  }))
})

test("generation reuse and changed proposal replay are refused before publication", async () => {
  await withFeature(createMemoryStorage(), ({ installations }) => Effect.gen(function* () {
    yield* installations.create(installation(key.plugin), manifest)
    const source = yield* installations.observe(key)
    const draft = draftOf(source, "B")
    const generationId = source.installation!.generationId
    assert.equal((yield* Effect.flip(installations.reserve(source, {
      ...draft, request: { ...draft.request, candidate: { ...draft.request.candidate, generationId } }, selection: { ...draft.selection!, generationId },
    })))._tag, "RevisionChanged")
    const reserved = yield* installations.reserve(source, draft)
    const changed = { ...draft, selection: { ...draft.selection!, enabled: false } }
    assert.equal((yield* Effect.flip(installations.reserve(source, changed)))._tag, "RevisionChanged")
    yield* installations.complete(reserved, committedOf(reserved))
    assert.equal((yield* Effect.flip(installations.reserve(source, changed)))._tag, "RevisionChanged")
  }))
})

test("policy growth cannot spend an owed result reservation; emergency disable and rejection still fit", async () => {
  const storage = createMemoryStorage()
  await withFeature(storage, ({ installations }) => Effect.gen(function* () {
    const created = yield* installations.create(installation(key.plugin), manifest)
    const now = yield* Clock.currentTimeMillis
    const template = draftOf(yield* installations.observe(key), "old")
    const receipts: Json[] = []
    for (let n = 0; n < selectionLimits.outcomes - 1; n += 1) {
      const candidate = { status: "rejected", payload: "a".repeat(64), installationId: created.installationId, reason: "\u0000".repeat(1024),
        binding: { operation: `old:${n}`, by: { kind: "person", id: "ann" }, action: "install", choice: "keep", acceptedAt: now, expiresAt: now + selectionLimits.replayMs },
        request: { ...template.request, expectedHead: undefined, attemptId: `old:${n}`, candidate: { ...template.request.candidate, generationId: `old-generation:${n}` } } }
      const value = jsonCopy({ ...created, revision: undefined, receipts: [...receipts, candidate] })
      if (jsonBytes(value) > selectionLimits.slotBytes - 16_000) break
      receipts.push(jsonCopy(candidate))
    }
    yield* Effect.promise(() => storage.save({ kind: "installation", key: "team/acme%2Fnotes/", expected: created.revision,
      value: jsonCopy({ ...created, revision: undefined, receipts }) }))
    const source = yield* installations.observe(key)
    const reserved = yield* installations.reserve(source, draftOf(source, "pending"))
    const growth = yield* Effect.flip(installations.save({ ...reserved.installation!, runsAs: { kind: "service", id: "\u0000".repeat(1024), for: "\u0000".repeat(1024) } }))
    assert.equal(growth._tag, "RevisionChanged")
    yield* installations.save({ ...reserved.installation!, enabled: false })
    const disabled = yield* installations.observe(key)
    const pending = disabled.pending!
    const rejected = yield* installations.complete(disabled, { receipt: {
      status: "rejected", payload: pending.payload, request: pending.request, binding: pending.binding,
      installationId: pending.installationId, previousHead: pending.request.expectedHead!, reason: "\u0000".repeat(1024),
    } })
    assert.equal(rejected.installation!.enabled, false)
    assert.equal(rejected.receipts.length, receipts.length + 1)
  }))
})
