import assert from "node:assert/strict"
import test from "node:test"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"

test("an exclusive writer excludes a second live owner and a delayed absent create after reopen", async () => {
  const backing = createMemoryStorageBacking()
  const first = createMemoryStorage(backing)
  const second = createMemoryStorage(backing)
  const owner = await first.installationSlots.claim()
  const absent = await first.installationSlots.observe("work/plugin/", owner, { vacant: true })
  await assert.rejects(second.installationSlots.claim(), /writer already open/u)
  await first.installationSlots.release(owner)
  const fresh = await second.installationSlots.claim()
  try {
    assert.notEqual(fresh, owner)
    const observed = await second.installationSlots.observe(absent.key, fresh, null)
    assert.notEqual(observed.condition, absent.condition)
    const saved = await second.installationSlots.compare({ key: absent.key, owner: fresh, condition: observed.condition, value: { selected: "new" } })
    assert.equal(saved.saved, true)
    assert.equal((await first.installationSlots.compare({ key: absent.key, owner, condition: absent.condition, value: "stale" })).saved, false)
    await assert.rejects(first.installationSlots.observe("never-created/", owner, null), /writer fenced/u)
    assert.equal(await second.read("installation", "never-created/"), undefined)
    await assert.rejects(first.save({ kind: "state", key: "old/", value: "stale", expected: "absent" }), /writer fenced/u)
    await assert.rejects(first.remove("installation", absent.key, saved.saved ? saved.revision : 0), /writer fenced/u)
    assert.deepEqual((await second.read("installation", absent.key))?.value, { selected: "new" })
  } finally {
    await second.installationSlots.release(fresh)
  }
})


test("a numeric removal invalidates a prior slot condition", async () => {
  const storage = createMemoryStorage()
  const owner = await storage.installationSlots.claim()
  try {
    const first = await storage.installationSlots.observe("work/plugin/", owner, { vacant: true })
    assert.equal(await storage.remove("installation", first.key, first.revision), true)
    assert.equal((await storage.installationSlots.compare({ key: first.key, owner, condition: first.condition, value: "revived" })).saved, false)
    assert.equal(await storage.read("installation", first.key), undefined)
  } finally {
    await storage.installationSlots.release(owner)
  }
})
