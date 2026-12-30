import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import { oneOwner } from "../../src/index.ts"
import { nativeInputs, ann, data, write } from "./host-support.ts"

const cases = [{ boundary: "reserve", committed: false }, { boundary: "reserve", committed: true },
  { boundary: "complete", committed: false }, { boundary: "complete", committed: true },
  { boundary: "reserve", committed: true, blocked: true }] as const
for (const scenario of cases) test(`the original finished ${scenario.boundary} reconciles an authority outage in the same Host, committed=${scenario.committed}, dailyBeforeCommit=${"blocked" in scenario}`, { timeout: 15_000 }, async t => {
  const { boundary, committed } = scenario, blocked = "blocked" in scenario
  const given = data()
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>(), readsFailed = Promise.withResolvers<void>()
  t.after(() => { release.resolve() })
  let lost = false, outage = false, puts = 0, loads = 0, stages = 0, failedReads = 0
  const unavailable = () => {
    failedReads += 1
    if (failedReads >= 2) readsFailed.resolve()
    return new Error("authority unavailable")
  }
  const storage = { ...given.storage,
    read: async (...args: Parameters<typeof given.storage.read>) => {
      if (outage && args[0] === "installation") throw unavailable()
      return given.storage.read(...args)
    },
    installationSlots: { ...given.storage.installationSlots,
      observe: async (...args: Parameters<typeof given.storage.installationSlots.observe>) => {
        if (outage) throw unavailable()
        return given.storage.installationSlots.observe(...args)
      },
      compare: async (change: Parameters<typeof given.storage.installationSlots.compare>[0]) => {
      const bytes = JSON.stringify(change.value)
      if (bytes.includes('"stageClaimed":true')) stages += 1
      if (!lost && bytes.includes(boundary === "reserve" ? '"pending":' : '"status":"committed"')) {
        lost = true
        if (blocked) { entered.resolve(); await release.promise }
        if (committed) assert.equal((await given.storage.installationSlots.compare(change)).saved, true)
        outage = true
        throw new Error("publication reply unavailable")
      }
      return given.storage.installationSlots.compare(change)
    } },
  }
  const files = { ...given.files,
    put: async (...args: Parameters<typeof given.files.put>) => { puts += 1; await given.files.put(...args) },
    load: async (...args: Parameters<typeof given.files.load>) => { loads += 1; return given.files.load(...args) },
  }
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  const inputs = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": storage }, files: { "extension-foundation/host/files": files },
    capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] }, networkAllow: { "extension-foundation/host/network-allow": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => {
      const bytes = given.archives.get(source.slice(4)); assert.ok(bytes); return bytes
    } }] },
    rights: { "extension-foundation/host/rights": oneOwner(ann.id) }, history: { "extension-foundation/host/plugin-history": given.history },
    secrets: { "extension-foundation/host/secret-store": given.secrets },
  }
  await Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    yield* TestClock.adjust(Date.now())
    const area = yield* commands.area("notes"), access = { connection: undefined, current: () => !commands.closed() }
    const review = yield* area.preview("mem:acme/a", ann, access)
    const caller = yield* Effect.forkChild(area.install(review.preview, ann, "fresh", access))
    if (blocked) {
      yield* Effect.promise(() => entered.promise)
      // The real reserve owns its CAS but has not persisted. Daily recovery must retain its witness through this absence.
      yield* TestClock.adjust("1 day")
      const absent = yield* Effect.promise(() => given.storage.read("installation", "notes/acme%2Fa/"))
      assert.ok(absent)
      assert.doesNotMatch(JSON.stringify(absent.value), /"pending":/u)
      assert.equal(stages, 0)
      release.resolve()
      yield* Effect.promise(() => readsFailed.promise)
      yield* TestClock.adjust(1)
    }
    const pending = yield* Fiber.join(caller)
    assert.equal(lost, true)
    assert.ok(failedReads > 0)
    assert.equal(pending.operation, review.operation)
    // A settled intent is not an accepted witness when every reservation observation failed.
    assert.equal(pending.status, boundary === "reserve" ? "unavailable" : "pending")
    assert.equal(puts, boundary === "reserve" ? 0 : 1)
    assert.equal(stages, boundary === "reserve" ? 0 : 1)
    assert.equal(loads, 0)
    outage = false
    yield* TestClock.adjust("1 day")
    assert.equal(puts, boundary === "reserve" ? 0 : 1)
    assert.equal(stages, boundary === "reserve" ? 0 : 1)
    const selected = boundary === "complete" && committed
    // Plugin modules load on their first protected call, rather than during runtime acquisition.
    assert.equal(loads, 0)
    const views = yield* area.list()
    assert.equal(views.length, selected ? 1 : 0)
    if (selected) {
      assert.equal(views[0]!.status, "running")
      assert.equal(yield* area.call(write, { text: "recovered canonical data" }, { by: ann }), "recovered canonical data")
      assert.equal(yield* area.call(write, {}, { by: ann }), "recovered canonical data")
      assert.equal(loads, 1)
      assert.equal(puts, 1)
      assert.equal(stages, 1)
    } else if (boundary === "reserve" && !committed) {
      assert.equal((yield* area.operation("acme/a", review.operation, ann)).status, "unavailable")
    } else {
      const canonical = yield* Effect.promise(() => given.storage.read("installation", "notes/acme%2Fa/"))
      assert.match(JSON.stringify(canonical?.value), /"reason":"recovery-required"/u)
    }
    assert.equal((yield* commands.close).complete, true)
  }).pipe(Effect.ensuring(Effect.sync(() => { release.resolve() })),
    Effect.provide(Layer.provideMerge(prepared.prepared.layer(HostRoots, { inputs }), TestClock.layer()))))
})
