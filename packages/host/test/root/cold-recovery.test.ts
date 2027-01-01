import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import { createMemoryStorage, createMemoryStorageBacking, createMemoryHistory, createMemorySecrets } from "../../src/testing.ts"
import type { PluginStorage } from "../../src/index.ts"
import { oneOwner } from "../../src/index.ts"
import { manifest, withFeature } from "../features/installations/support.ts"
import { draftOf } from "../features/installations/selection-support.ts"
import { nativeInputs, ann, memoryFiles, open, data } from "./host-support.ts"

const key = { area: "team", plugin: manifest.id }
const isObject = (value: Json | undefined): value is { readonly [name: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value)
async function abandoned() {
  const backing = createMemoryStorageBacking()
  await withFeature(createMemoryStorage(backing), ({ installations, archive, sets }) => Effect.gen(function* () {
    const initial = yield* installations.observe(key), draft = draftOf(initial, "cold")
    yield* installations.reserve(initial, draft)
    const next = { ...manifest, version: "2.0.0" }
    yield* archive.saveManifest(key.area, draft.target!.digest, next)
    const failure = yield* Effect.flip(sets.stage({ key, set: draft.target!.data, digest: draft.target!.digest, manifest: next }, writer =>
      Effect.andThen(writer.write({ state: "acme/notes/count", owner: "person:ann", item: "", value: 7, activity: "old-process" }), Effect.fail("process ended during migration"))))
    assert.equal(failure, "process ended during migration")
  }))
  return backing
}
const inputsFor = (storage: PluginStorage) => ({
    ...nativeInputs,
  storage: { "extension-foundation/host/storage": storage }, files: { "extension-foundation/host/files": memoryFiles() },
  capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
  events: { "extension-foundation/host/application-events": [] }, sources: { "extension-foundation/host/package-sources": [] },
  networkAllow: { "extension-foundation/host/network-allow": [] }, rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
  history: { "extension-foundation/host/plugin-history": createMemoryHistory() }, secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
})

test("close during the actual cold resume CAS reports pending without releasing storage, then reobserves settlement", { timeout: 15_000 }, async (t) => {
  const stored = createMemoryStorage(await abandoned()), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let blocked = true, exclusions = 0
  const storage: PluginStorage = { ...stored, installationSlots: { ...stored.installationSlots,
    compare: async (change) => { if (blocked) { blocked = false; entered.resolve(); await release.promise } return stored.installationSlots.compare(change) },
    release: async (owner) => { exclusions += 1; await stored.installationSlots.release(owner) },
  } }
  const host = await open({ ...data(), storage })
  t.after(async () => { release.resolve(); await host.close() })
  const opening = host.area(key.area).then(() => false, () => true)
  await entered.promise
  const pending = await host.close()
  assert.equal(pending.settled, false)
  assert.equal(exclusions, 0)
  release.resolve()
  assert.equal(await opening, true)
  let report = await host.close()
  for (let turn = 0; !report.settled && turn < 100; turn += 1) {
    await new Promise<void>(resolve => setImmediate(resolve)); report = await host.close()
  }
  assert.equal(report.settled, true)
  assert.equal(exclusions, 1)
})

test("daily pass retries the exact cold claim after a lost resume acknowledgement without restarting the Host", async () => {
  const stored = createMemoryStorage(await abandoned())
  const initial = await stored.read("installation", "team/acme%2Fnotes/")
  assert.ok(initial)
  assert.ok(isObject(initial.value) && isObject(initial.value.pending))
  const pending = initial.value.pending
  const request = pending.request, target = pending.target
  assert.ok(isObject(request) && isObject(target))
  assert.equal((await stored.list("state", { from: "team/", to: "team0" })).length, 1)
  const changes: Json[] = []
  let lostReply = true, comparisons = 0
  const storage: PluginStorage = { ...stored, installationSlots: { ...stored.installationSlots,
    compare: async (change) => { const result = await stored.installationSlots.compare(change); comparisons += 1
      assert.equal(result.saved, true)
      changes.push(structuredClone(change.value))
      if (lostReply) { lostReply = false; throw new Error("lost resume acknowledgement") } return result },
  } }
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    yield* TestClock.adjust(Date.now())
    const area = yield* commands.area(key.area)
    assert.deepEqual(yield* area.list(), [])
    assert.equal((yield* area.operation(key.plugin, "operation:cold", ann)).status, "pending")
    assert.equal(comparisons, 1)
    yield* TestClock.adjust("1 day")
    const outcome = yield* area.operation(key.plugin, "operation:cold", ann)
    // The owner omits expired terminal receipts from outcome(), so this public read cannot establish historical acceptance.
    assert.equal(outcome.status, "unavailable")
    if (outcome.status === "unavailable") assert.equal(outcome.reason, "not-established")
    const canonical = yield* Effect.promise(() => storage.read("installation", "team/acme%2Fnotes/"))
    assert.match(JSON.stringify(canonical?.value), /"operation":"operation:cold"/u)
    assert.match(JSON.stringify(canonical?.value), /"status":"rejected"/u)
    assert.match(JSON.stringify(canonical?.value), /"reason":"recovery-required"/u)
    assert.doesNotMatch(JSON.stringify(canonical?.value), /"pending":/u)
    assert.equal(comparisons, 3)
    const [resumed, rejected, acknowledged] = changes
    assert.ok(isObject(resumed) && isObject(resumed.pending))
    assert.equal(typeof resumed.pending.owner, "string")
    assert.notEqual(resumed.pending.owner, pending.owner)
    assert.deepEqual(resumed.pending, { ...pending, owner: resumed.pending.owner })
    assert.ok(isObject(rejected))
    assert.equal(rejected.pending, undefined)
    assert.deepEqual(rejected.receipts, [{ binding: pending.binding, installationId: pending.installationId,
      request, payload: pending.payload, status: "rejected", reason: "recovery-required" }])
    assert.deepEqual(rejected.cleanup, [{ attemptId: request.attemptId, installationId: pending.installationId,
      data: target.data, digest: target.digest }])
    const { cleanup: _completed, ...retained } = rejected
    assert.deepEqual(acknowledged, retained)
    assert.deepEqual(canonical?.value, acknowledged)
    assert.deepEqual(yield* Effect.promise(() => storage.list("state", { from: "team/", to: "team0" })), [])
    assert.deepEqual(yield* area.list(), [])
    assert.equal((yield* commands.close).settled, true)
  }).pipe(Effect.provide(Layer.provideMerge(prepared.prepared.layer(HostRoots, { inputs: inputsFor(storage) }), TestClock.layer()))))
})
