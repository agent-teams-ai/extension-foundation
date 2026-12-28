import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { createMemoryStorage, createMemoryStorageBacking } from "../../src/testing.ts"
import { ann, archiveOf, code, open, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"
import { bound, fixture, info, installed, only, post } from "./permission-support.ts"

const capability = { ...info, input: {
  type: "object", properties: { project: { type: "string" } }, required: ["project"], additionalProperties: false,
} } as const

const restartable = () => {
  const backing = createMemoryStorageBacking()
  const given = fixture(bound, { capability, add: ({ projectId }) => ({ project: projectId }) })
  return { given: { ...given, storage: createMemoryStorage(backing) }, reopen: () => createMemoryStorage(backing) }
}

const isRecord = (value: Json): value is Readonly<Record<string, Json>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const grantRoots = async (storage: Data["storage"]) => {
  const records = await storage.list("grants", { from: "notes/", to: "notes0" })
  return records.flatMap(({ value }) => {
    if (!isRecord(value) || !Array.isArray(value.grants)) return []
    const grants: readonly Json[] = value.grants
    return grants.filter((item) => isRecord(item) && typeof item.root === "string")
  })
}

test("actual nested protected entries retain their root across another root's grant and settlement", { timeout: 15_000 }, async () => {
  const given = fixture(bound, { capability, add: ({ projectId }) => ({ project: projectId }) })
  const nested = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const retired = Promise.withResolvers<void>()
  const secondRetired = Promise.withResolvers<void>()
  let firstRoot: string | undefined
  let secondRoot: string | undefined
  let first: ReturnType<typeof post> | undefined
  const rootIds = async () => (await grantRoots(given.storage)).flatMap(grant =>
    isRecord(grant) && typeof grant.root === "string" ? [grant.root] : [])
  let finishedRoots = 0
  const storage: Data["storage"] = { ...given.storage, save: async (record) => {
    const result = await given.storage.save(record)
    if (record.kind === "grants" && result.saved) {
      const roots = await rootIds()
      if (firstRoot !== undefined) secondRoot ??= roots.find(root => root !== firstRoot)
      if (secondRoot !== undefined && roots.length === 1 && roots[0] === firstRoot && finishedRoots === 1) secondRetired.resolve()
      if (roots.length === 0 && finishedRoots > 0) retired.resolve()
    }
    return result
  } }
  const files: Data["files"] = { ...given.files, load: async () => ({ run: async (input: { readonly projectId: string }, ctx: {
    readonly notes: { readonly add: (value: Json) => Promise<Json> }
  }) => {
    await ctx.notes.add({ project: input.projectId })
    if (input.projectId === "p1") { nested.resolve(); await release.promise }
    await ctx.notes.add({ project: input.projectId })
    finishedRoots += 1
    return {}
  } }) }
  const host = await open({ ...given, storage, files })
  const area = await host.area("notes")
  try {
    await installed(area)
    assert.equal(await code(post(area)), "denied")
    await area.answer(await only(area), "once", ann)
    first = post(area)
    await nested.promise
    const held = await rootIds()
    assert.equal(held.length, 1)
    firstRoot = held[0]
    assert.ok(firstRoot)
    assert.equal(await code(post(area, "p2")), "denied")
    await area.answer(await only(area), "once", ann)
    assert.equal(await code(post(area, "p2")), "done")
    assert.ok(secondRoot, "the second root actually consumed its own once grant")
    await secondRetired.promise
    assert.deepEqual(await rootIds(), [firstRoot], "after B's storage ACK exactly the held root A still owns its spent grant")
    release.resolve()
    assert.equal(await code(first), "done")
    await retired.promise
    assert.equal(given.sent.length, 4)
    assert.deepEqual(await grantRoots(storage), [])
    assert.equal(await code(post(area)), "denied", "a new root cannot reuse a retired once decision")
  } finally {
    release.resolve()
    await first?.catch(() => undefined)
    let cleanup = await host.close()
    if (!cleanup.settled) {
      await new Promise<void>(resolve => setImmediate(resolve))
      cleanup = await host.close()
    }
    assert.equal(cleanup.settled, true, JSON.stringify(cleanup))
  }
})

test("an exclusive successor restores pending delivery roots before pruning spent grants", { timeout: 15_000 }, async () => {
  const { given, reopen } = restartable()
  given.archives.set("acme/a", archiveOf("acme/a", { ...bound, contributes: [
    ...(bound.contributes ?? []),
    { id: "acme/a/after", action: "observe", target: write, fields: {}, uses: [], file: "logic/write.js" },
  ] }))
  const scheduled = Promise.withResolvers<void>()
  const restored = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const retired = Promise.withResolvers<void>()
  let first = true
  const storage: Data["storage"] = { ...given.storage, save: async (record) => {
    const result = await given.storage.save(record)
    const value = record.value
    if (result.saved && record.kind === "events" && isRecord(value)) {
      const waiting = value.waiting
      if (waiting !== undefined && isRecord(waiting) && Object.values(waiting).some((entry) => isRecord(entry) && entry.tries === 1)) scheduled.resolve()
    }
    return result
  } }
  const files: Data["files"] = { ...given.files, load: async () => ({ run: async (input: Json, ctx: {
    readonly notes: { readonly add: (value: Json) => Promise<Json> }
  }) => {
    if (typeof input === "object" && input !== null && !Array.isArray(input) && "input" in input) {
      if (first) { first = false; throw new Error("retry this delivery") }
      restored.resolve()
      await release.promise
    } else if (typeof input === "object" && input !== null && !Array.isArray(input) && "projectId" in input) {
      await ctx.notes.add({ project: input.projectId! })
    }
    return {}
  } }) }
  const host = await open({ ...given, storage, files })
  const area = await host.area("notes")
  try {
    await installed(area)
    assert.equal(await code(post(area)), "denied")
    await area.answer(await only(area), "once", ann)
    assert.equal(await code(post(area)), "done")
    await scheduled.promise
    assert.equal((await grantRoots(storage)).length, 1)
    assert.equal((await host.close()).settled, true, "only a durable retry remains")
    const fresh = reopen()
    const successorStorage: Data["storage"] = { ...fresh, save: async (record) => {
      const result = await fresh.save(record)
      if (record.kind === "grants" && result.saved && (await grantRoots(fresh)).length === 0) retired.resolve()
      return result
    } }
    const successor = await open({ ...given, storage: successorStorage, files })
    try {
      await successor.area("notes")
      await restored.promise
      assert.equal((await grantRoots(successorStorage)).length, 1, "restoration retained the original root before recovery")
      release.resolve()
      await retired.promise
      assert.deepEqual(await grantRoots(successorStorage), [])
    } finally { release.resolve(); await successor.close() }
  } finally { release.resolve(); await host.close() }
})

test("durable delivery acknowledgement retains the operation's once grant until actual removal", { timeout: 15_000 }, async () => {
  const { given, reopen } = restartable()
  given.archives.set("acme/a", archiveOf("acme/a", { ...bound, contributes: [
    ...(bound.contributes ?? []),
    { id: "acme/a/after", action: "observe", target: write, fields: {}, uses: [], file: "logic/write.js" },
  ] }))
  const removing = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const removed = Promise.withResolvers<void>()
  const retired = Promise.withResolvers<void>()
  let waiting = false
  const storage: Data["storage"] = { ...given.storage,
    remove: async (kind, key, expected) => {
      if (kind === "events") { waiting = true; removing.resolve(); await release.promise }
      const result = await given.storage.remove(kind, key, expected)
      if (kind === "events") removed.resolve()
      return result
    },
    save: async (record) => {
      const result = await given.storage.save(record)
      if (waiting && record.kind === "grants" && result.saved && (await grantRoots(given.storage)).length === 0) retired.resolve()
      return result
    },
  }
  const files: Data["files"] = { ...given.files, load: async () => ({ run: async (input: Json, ctx: {
    readonly notes: { readonly add: (value: Json) => Promise<Json> }
  }) => {
    if (typeof input === "object" && input !== null && !Array.isArray(input) && "projectId" in input) await ctx.notes.add({ project: input.projectId! })
    return {}
  } }) }
  const host = await open({ ...given, storage, files })
  const area = await host.area("notes")
  try {
    await installed(area)
    assert.equal(await code(post(area)), "denied")
    await area.answer(await only(area), "once", ann)
    assert.equal(await code(post(area)), "done")
    await removing.promise
    assert.equal((await grantRoots(storage)).length, 1)
    release.resolve()
    await removed.promise
    await retired.promise
    assert.deepEqual(await grantRoots(storage), [])
    assert.equal((await host.close()).settled, true)
    const successorStorage = reopen()
    const successor = await open({ ...given, storage: successorStorage, files })
    try {
      await successor.area("notes")
      assert.deepEqual(await grantRoots(successorStorage), [])
    } finally { await successor.close() }
  } finally { release.resolve(); await host.close() }
})

test("one EOF-style Host close joins the original delayed retirement acknowledgement", { timeout: 15_000 }, async () => {
  const given = fixture(bound, { capability, add: ({ projectId }) => ({ project: projectId }) })
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let hadRoot = false
  let retirements = 0
  const storage: Data["storage"] = { ...given.storage, save: async (record) => {
    const result = await given.storage.save(record)
    if (record.kind === "grants" && result.saved) {
      const roots = await grantRoots(given.storage)
      if (roots.length > 0) hadRoot = true
      else if (hadRoot) {
        retirements += 1
        entered.resolve()
        await release.promise
      }
    }
    return result
  } }
  const host = await open({ ...given, storage })
  const area = await host.area("notes")
  try {
    await installed(area)
    assert.equal(await code(post(area)), "denied")
    await area.answer(await only(area), "once", ann)
    assert.equal(await code(post(area)), "done")
    await entered.promise
    let observed = false
    const closing = host.close().then(report => { observed = true; return report })
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(observed, false, "the original writer is still awaiting its durable acknowledgement")
    release.resolve()
    const report = await closing
    assert.equal(report.complete, true, JSON.stringify(report))
    assert.equal(report.settled, true)
    assert.deepEqual(report.debts, [])
    assert.equal(retirements, 1, "close observes the already admitted write instead of creating another one")
    assert.deepEqual(await host.close(), report)
  } finally { release.resolve(); await host.close() }
})
