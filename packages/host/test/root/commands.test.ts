import assert from "node:assert/strict"
import test from "node:test"
import { HostError, oneOwner, openHost } from "../../src/index.ts"
import type { Area, HostOptions } from "../../src/index.ts"
import {
  ann, archiveOf, capabilities, code, data, install, installAll, note, open, place, plugins, remove, revisionOf, write,
} from "./host-support.ts"
import type { Data } from "./host-support.ts"

const tabs = (area: Area) => area.items(place).map((entry) => entry.plugin)

test("openHost without one of the ports of the application is refused and names it", async () => {
  const given = data()
  const options = {
    storage: given.storage, files: given.files, capabilities,
    rights: oneOwner(ann.id), history: given.history, secrets: given.secrets,
  }
  for (const port of ["rights", "history", "secrets"] as const) {
    // What JavaScript can do although the types forbid it.
    const without = { ...options, [port]: undefined } as unknown as HostOptions
    await assert.rejects(openHost(without), (error: unknown) => {
      assert.ok(error instanceof HostError)
      assert.deepEqual([error.code, error.detail], ["port-required", { port }])
      return true
    })
  }
})

test("disabling the middle plugin switches off exactly its dependants, enabling brings them back", async () => {
  const host = await open(data())
  const area = await host.area("notes")
  await installAll(area)
  assert.deepEqual(tabs(area), [...plugins])
  const changed = await area.disable("bob/b", await revisionOf(area, "bob/b"), ann)
  const because = { reason: "disabled", plugin: "bob/b" }
  assert.deepEqual(changed.stopped, ["carol/c", "bob/b"])
  assert.deepEqual((await area.list()).map((view) => [view.plugin, view.status, view.because]), [
    ["acme/a", "running", undefined], ["bob/b", "disabled", because], ["carol/c", "waiting", because],
  ])
  assert.deepEqual(tabs(area), ["acme/a"])
  await area.enable("bob/b", await revisionOf(area, "bob/b"), ann)
  assert.deepEqual(tabs(area), [...plugins])
  assert.equal((await host.close()).complete, true)
})

test("a plugin that fails at start leaves the others working and its dependants waiting for it", async () => {
  const given = data()
  const bad = { id: "bob/b/tick", action: "add" as const, target: "host/schedule", fields: { every: "oops" }, uses: [], file: "logic/write.js" }
  given.archives.set("bob/b", archiveOf("bob/b", { contributes: [bad] }))
  const host = await open(given)
  const area = await host.area("notes")
  await installAll(area)
  const because = { reason: "failed", plugin: "bob/b" }
  assert.deepEqual((await area.list()).map((view) => [view.plugin, view.status, view.because]), [
    ["acme/a", "running", undefined], ["bob/b", "failed", because], ["carol/c", "waiting", because],
  ])
  assert.deepEqual(tabs(area), ["acme/a"])
  await host.close()
})

test("two commands with one revision: one succeeds, the other is refused", async () => {
  const host = await open(data())
  const area = await host.area("notes")
  await install(area, "acme/a")
  const revision = await revisionOf(area, "acme/a")
  const both = await Promise.all([code(area.disable("acme/a", revision, ann)), code(area.enable("acme/a", revision, ann))])
  assert.deepEqual(both.toSorted(), ["done", "revision-changed"])
  await host.close()
})

test("an archive that changed between preview and install installs nothing", async () => {
  const given = data()
  const host = await open(given)
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a", ann)
  given.archives.set("acme/a", archiveOf("acme/a", { title: "another" }))
  assert.equal(await code(area.install(preview.preview, ann)), "revision-changed")
  assert.deepEqual(await area.list(), [])
  await host.close()
})

test("preview says what is missing and what it would replace", async () => {
  const given = data()
  const host = await open(given)
  const area = await host.area("notes")
  const preview = await area.preview("mem:bob/b", ann)
  assert.deepEqual(preview.missing, [{ kind: "plugin", id: "acme/a", reason: "absent", optional: false }])
  await install(area, "bob/b")
  const again = await area.preview("mem:bob/b", ann)
  assert.equal(again.replaces?.version, "1.0.0")
  assert.deepEqual(again.choices, ["update"])
  assert.equal(again.update?.from, "1.0.0")
  const before = await area.list()
  assert.equal(await code(area.install(again.preview, ann)), "already-installed")
  assert.deepEqual(await area.list(), before)
  assert.equal((await area.operation("bob/b", again.operation, ann)).status, "unavailable")
  await host.close()
})

test("a valid replacement is refused before its archive is stored and the original remains useful", async (t) => {
  const given = data()
  const stored: string[] = []
  const host = await open({ ...given, files: { ...given.files, put: async (contents) => {
    stored.push(contents.digest)
    await given.files.put(contents)
  } } })
  t.after(async () => { assert.equal((await host.close()).complete, true) })
  const area = await host.area("notes")
  const original = await area.preview("mem:acme/a", ann)
  await area.install(original.preview, ann)
  const before = await area.list()
  assert.equal(await area.call(write, { text: "kept" }, ann), "kept")

  given.archives.set("acme/a", archiveOf("acme/a", { version: "2.0.0" }))
  const replacement = await area.preview("mem:acme/a", ann)
  assert.equal(replacement.manifest.version, "2.0.0")
  assert.notEqual(replacement.digest, original.digest)
  assert.deepEqual(replacement.replaces, { version: "1.0.0", revision: await revisionOf(area, "acme/a") })
  assert.deepEqual(replacement.missing, [])
  assert.deepEqual(replacement.choices, ["update"])
  await assert.rejects(area.install(replacement.preview, ann), { name: "HostError", code: "already-installed" })

  assert.deepEqual(stored, [original.digest])
  assert.deepEqual(await area.list(), before)
  assert.equal(await area.call(write, {}, ann), "kept")
})

test("the first area fails with the storage and the next call succeeds", async () => {
  const given = data()
  let choiceReads = 0
  const storage: Data["storage"] = {
    ...given.storage,
    read: async (kind, key) => {
      // Cold maintenance is a separate debt-bearing pass. Fail the authoritative settle read, not its passive inventory.
      if (kind === "choices" && ++choiceReads === 1) {throw new Error("disk")}
      return given.storage.read(kind, key)
    },
  }
  const host = await open({ ...given, storage })
  assert.equal(await code(host.area("notes")), "storage-failed")
  assert.equal(choiceReads, 1)
  const area = await host.area("notes")
  assert.equal(choiceReads, 2)
  assert.equal(await host.area("notes"), area)
  assert.equal(choiceReads, 2)
  await host.close()
})

test("an area id that cannot be a key is refused", async () => {
  const host = await open(data())
  for (const id of ["", "x".repeat(201), "a\ud800"]) {
    assert.equal(await code(host.area(id)), "bad-area", JSON.stringify(id))
  }
  await host.close()
})

test("close retains an accepted preparation, fences publication, and refuses new work", { timeout: 15_000 }, async t => {
  const given = data()
  const reached = Promise.withResolvers<void>(), released = Promise.withResolvers<void>()
  let puts = 0, loads = 0, stages = 0, commits = 0, exclusions = 0
  const files: Data["files"] = {
    ...given.files,
    put: async (contents) => {
      puts += 1
      reached.resolve()
      await released.promise
      await given.files.put(contents)
    },
    load: async (...args) => {loads += 1; return given.files.load(...args)},
  }
  const storage: Data["storage"] = { ...given.storage, installationSlots: { ...given.storage.installationSlots,
    compare: async change => {
      const bytes = JSON.stringify(change.value)
      if (bytes.includes('"stageClaimed":true')) {stages += 1}
      if (bytes.includes('"status":"committed"')) {commits += 1}
      return given.storage.installationSlots.compare(change)
    },
    release: async owner => {exclusions += 1; await given.storage.installationSlots.release(owner)},
  } }
  const host = await open({ ...given, files, storage })
  t.after(async () => {released.resolve(); await host.close()})
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a", ann)
  const installing = area.install(preview.preview, ann)
  await reached.promise
  const reserved = await storage.read("installation", "notes/acme%2Fa/")
  assert.match(JSON.stringify(reserved?.value), /"pending":/u)
  assert.ok(JSON.stringify(reserved?.value).includes(JSON.stringify(preview.operation)))
  const pending = await host.close()
  assert.equal(pending.complete, false)
  assert.equal(pending.settled, false)
  assert.equal(exclusions, 0)
  assert.equal(await code(area.list()), "host-closed")
  released.resolve()
  assert.deepEqual(await installing, { operation: preview.operation, status: "refused", action: "install", code: "cancelled" })
  const terminal = await storage.read("installation", "notes/acme%2Fa/")
  assert.match(JSON.stringify(terminal?.value), /"vacant":true/u)
  assert.match(JSON.stringify(terminal?.value), /"status":"rejected"/u)
  assert.match(JSON.stringify(terminal?.value), /"reason":"cancelled"/u)
  assert.doesNotMatch(JSON.stringify(terminal?.value), /"pending":/u)
  assert.ok(JSON.stringify(terminal?.value).includes(JSON.stringify(preview.operation)))
  assert.deepEqual([puts, stages, commits, loads], [1, 0, 0, 0])
  const settled = await host.close()
  assert.deepEqual(settled, { complete: true, settled: true, debts: [] })
  assert.equal(exclusions, 1)
  assert.deepEqual(await host.close(), settled)

  const refused = [
    host.area("notes"), area.preview("mem:acme/a", ann), area.install(preview.preview, ann),
    area.enable("acme/a", 1, ann), area.disable("acme/a", 1, ann), area.remove("closed-ref", ann, "keep"), area.choose(place, undefined, ann),
    area.order(place, [], ann), area.list(), area.call(write, {}, ann), area.emit("x/y", null, { eventId: "1", by: ann }),
    area.relations(), area.diagnostics(),
  ]
  for (const work of refused) {
    assert.equal(await code(work), "host-closed")
  }
  assert.throws(() => area.items(place), { code: "host-closed" })
})

test("state is written by the plugin and kept or deleted on remove", async () => {
  const given = data()
  const host = await open(given)
  const area = await host.area("notes")
  await install(area, "acme/a")
  assert.equal(await area.call(write, { text: "kept" }, ann), "kept")
  await remove(area, "acme/a", "keep")
  await install(area, "acme/a", "reuse")
  assert.equal(await area.call(write, {}, ann), "kept")
  await remove(area, "acme/a", "delete")
  await install(area, "acme/a")
  assert.equal(await area.call(write, {}, ann), "empty")
  assert.ok((await area.relations()).explain("plugin:acme/a").items.length > 0, note)
  await host.close()
})
