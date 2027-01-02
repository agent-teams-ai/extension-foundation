import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { nextGenerationId } from "../../src/features/installations/index.ts"
import { withFeature } from "../features/installations/support.ts"
import { removalChoice } from "../../src/features/commands/application/records/retention.ts"
import { ann, data, install, open, write } from "./host-support.ts"

const key = { area: "notes", plugin: "acme/a" }, range = { from: "notes/", to: "notes0" }

test("reviewed Keep removes work and retains an indefinite archive across cold zero-active maintenance", async t => {
  const given = data(), host = await open(given)
  t.after(async () => { await host.close() })
  const area = await host.area(key.area)
  await install(area, key.plugin)
  await area.call(write, { text: "ordinary user data" }, ann)
  const before = await given.storage.list("state", range)
  const review = await area.previewRemoval(key.plugin, ann)
  assert.deepEqual(review.choices, ["keep", "delete"])
  assert.deepEqual(review.keeps, ["ordinary-data", "settings"])
  const removed = await area.remove(review.preview, ann)
  assert.equal(removed.operation, review.operation)
  assert.equal(removed.status, "removed")
  assert.deepEqual(await area.list(), [])
  assert.equal((await area.remove(review.preview, ann)).status, "removed")
  await host.close()
  await withFeature(given.reopenStorage(), ({ archive }) => Effect.gen(function* () {
    const kept = yield* archive.get(key)
    assert.ok(kept)
    assert.equal(kept.expiresAt, undefined)
    assert.equal(kept.deleting, undefined)
  }))
  const reopened = await open({ ...given, storage: given.reopenStorage() })
  t.after(async () => { await reopened.close() })
  const empty = await reopened.area(key.area)
  assert.deepEqual(await empty.list(), [])
  assert.equal((await empty.operation(key.plugin, review.operation, ann)).status, "removed")
  assert.deepEqual(await given.storage.list("state", range), before)
})

test("confirmed Delete purges only the archived lifetime and a new installation starts with empty data", async t => {
  const given = data(), host = await open(given)
  t.after(async () => { await host.close() })
  const area = await host.area(key.area)
  await install(area, key.plugin)
  await area.call(write, { text: "explicitly deleted" }, ann)
  const review = await area.previewRemoval(key.plugin, ann)
  assert.equal((await area.remove(review.preview, ann, "delete")).status, "removed")
  assert.deepEqual(await given.storage.list("state", range), [])
  assert.deepEqual(await given.storage.list("archive", range), [])
  await install(area, key.plugin)
  assert.equal(await area.call(write, {}, ann), "empty")
})

test("cold recovery completes the original accepted removal without a new preview, migration or data deletion", async t => {
  const given = data(), first = await open(given), area = await first.area(key.area)
  await install(area, key.plugin)
  await area.call(write, { text: "kept by original consent" }, ann)
  await first.close()
  const before = await given.storage.list("state", range)
  await withFeature(given.reopenStorage(), ({ installations }) => Effect.gen(function* () {
    const slot = yield* installations.observe(key), current = slot.installation
    assert.ok(current)
    const at = Date.now(), choice = removalChoice({ removedAt: at }, "keep"), generationId = nextGenerationId(slot)
    assert.ok(generationId)
    yield* installations.reserveAdmitted(slot, { installationId: current.installationId, basis: slot.basis,
      binding: { operation: "original-removal", by: ann, action: "remove", choice },
      target: { version: current.version, digest: current.digest, source: current.source, data: current.data, at },
      request: { domainId: slot.domainId, attemptId: "original-removal", basis: slot.basis,
        expectedHead: { generationId: current.generationId, revision: current.headRevision }, candidate: { generationId, closureId: current.digest,
          contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } } }, () => Effect.void)
  }))
  const reopened = await open({ ...given, storage: given.reopenStorage() })
  t.after(async () => { await reopened.close() })
  const recovered = await reopened.area(key.area)
  assert.deepEqual(await recovered.list(), [])
  assert.equal((await recovered.operation(key.plugin, "original-removal", ann)).status, "removed")
  assert.deepEqual(await given.storage.list("state", range), before)
})
