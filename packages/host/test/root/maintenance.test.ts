import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { HostRoots, prepareHost } from "../../src/composition/host.root.ts"
import { oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"
import { nativeInputs, memoryFiles } from "./host-support.ts"

test("actual empty Host area collects on open and daily, preserves failure debt, and removes its timer on close", async () => {
  const stored = createMemoryStorage()
  let collections = 0, unavailable = false
  const storage: typeof stored = { ...stored, list: async (kind, range) => {
    if (kind === "manifest") { collections += 1; if (unavailable) throw new Error("temporary manifest inventory failure") }
    return stored.list(kind, range)
  } }
  const prepared = await prepareHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  const inputs = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": storage }, files: { "extension-foundation/host/files": memoryFiles() },
    capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] }, sources: { "extension-foundation/host/package-sources": [] },
    networkAllow: { "extension-foundation/host/network-allow": [] }, rights: { "extension-foundation/host/rights": oneOwner("owner") },
    history: { "extension-foundation/host/plugin-history": createMemoryHistory() }, secrets: { "extension-foundation/host/secret-store": createMemorySecrets() },
  }
  await Effect.runPromise(Effect.gen(function* () {
    const { commands } = yield* HostRoots
    const area = yield* commands.area("empty")
    assert.deepEqual(yield* area.list(), [])
    assert.equal(collections, 1)
    yield* commands.area("empty")
    yield* TestClock.adjust("23 hours")
    assert.equal(collections, 1)
    unavailable = true
    yield* TestClock.adjust("1 hour")
    assert.equal(collections, 2)
    assert.ok((yield* area.diagnostics()).some((entry) => entry.code === "cleanup-pending"))
    unavailable = false
    yield* TestClock.adjust("1 day")
    assert.equal(collections, 3)
    assert.equal((yield* commands.close).complete, true)
    yield* TestClock.adjust("2 days")
    assert.equal(collections, 3)
  }).pipe(Effect.provide(Layer.provideMerge(prepared.prepared.layer(HostRoots, { inputs }), TestClock.layer()))))
})
