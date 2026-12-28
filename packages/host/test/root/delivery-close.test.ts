import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import type { CleanupReport } from "../../src/index.ts"
import { ann, archiveOf, data, install, open, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"

const prepared = () => {
  const given = data()
  const observed = Promise.withResolvers<void>()
  let effects = 0
  given.archives.set("acme/a", archiveOf("acme/a", { contributes: [
    { id: "acme/a/main", action: "handle", target: write, fields: {}, uses: [], file: "logic/write.js" },
    { id: "acme/a/after", action: "observe", target: write, fields: {}, uses: [], file: "logic/write.js" },
  ] }))
  const files: Data["files"] = { ...given.files, load: async () => ({ run: async (input: Json) => {
    if (typeof input === "object" && input !== null && "input" in input) {
      effects += 1
      observed.resolve()
    }
    return null
  } }) }
  return { given: { ...given, files }, observed: observed.promise, effects: () => effects }
}

test("Host.close settles an ordinary delivered observation", async () => {
  const { given, observed, effects } = prepared()
  const removed = Promise.withResolvers<void>()
  const storage: Data["storage"] = { ...given.storage, remove: async (kind, key, expected) => {
    const result = await given.storage.remove(kind, key, expected)
    if (kind === "events") { removed.resolve() }
    return result
  } }
  const host = await open({ ...given, storage })
  const area = await host.area("notes")
  await install(area, "acme/a")
  await area.call(write, {}, ann)
  await observed
  await removed.promise
  assert.deepEqual(await host.close(), { complete: true, settled: true, debts: [] })
  assert.equal(effects(), 1)
})

test("Host.close reports an unresolved acknowledgement and its original writer finishes after close", async () => {
  const { given, observed, effects } = prepared()
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  const finished = Promise.withResolvers<void>()
  const writer = { started: false }
  const storage: Data["storage"] = { ...given.storage, remove: async (kind, key, expected) => {
    if (kind !== "events") { return given.storage.remove(kind, key, expected) }
    writer.started = true
    reached.resolve()
    try {
      await released.promise
      return await given.storage.remove(kind, key, expected)
    } finally { finished.resolve() }
  } }
  const host = await open({ ...given, storage })
  let closing: Promise<CleanupReport> | undefined
  try {
    const area = await host.area("notes")
    await install(area, "acme/a")
    await area.call(write, {}, ann)
    await observed
    await reached.promise
    closing = host.close()
    const report = await closing
    assert.equal(report.complete, false)
    assert.equal(report.settled, false)
    assert.equal(report.debts.length, 1)
    const debt = report.debts[0]
    assert.ok(typeof debt === "object" && debt !== null && "identity" in debt && "phase" in debt)
    assert.deepEqual(Object.keys(debt).toSorted(), ["identity", "kind", "phase", "revision"])
    assert.equal(debt.phase, "writing")
    assert.ok(typeof debt.identity === "object" && debt.identity !== null)
    assert.deepEqual(Object.keys(debt.identity).toSorted(), ["area", "event", "eventId", "root"])
  } finally {
    released.resolve()
    if (writer.started) { await finished.promise }
    try { await closing }
    finally {
      // The native writer observes its ACK before the same Host owner is reobserved.
      await new Promise<void>(resolve => setImmediate(resolve))
      assert.deepEqual(await host.close(), { complete: true, settled: true, debts: [] })
    }
  }
  assert.equal(effects(), 1)
  const restarted = await open({ ...given, storage: given.reopenStorage() })
  try {
    await restarted.area("notes")
    assert.equal(effects(), 1)
  } finally {
    assert.deepEqual(await restarted.close(), { complete: true, settled: true, debts: [] })
  }
})
