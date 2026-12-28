import assert from "node:assert/strict"
import test from "node:test"
import { HostError, oneOwner, openHost } from "../../src/index.ts"
import type { Area, HostOptions } from "../../src/index.ts"
import {
  ann, archiveOf, capabilities, code, data, install, installAll, note, open, place, plugins, revisionOf, write,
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
  const preview = await area.preview("mem:acme/a")
  given.archives.set("acme/a", archiveOf("acme/a", { title: "another" }))
  assert.equal(await code(area.install(preview, ann)), "revision-changed")
  assert.deepEqual(await area.list(), [])
  await host.close()
})

test("preview says what is missing and what it would replace", async () => {
  const given = data()
  const host = await open(given)
  const area = await host.area("notes")
  const preview = await area.preview("mem:bob/b")
  assert.deepEqual(preview.missing, [{ kind: "plugin", id: "acme/a", reason: "absent", optional: false }])
  await install(area, "bob/b")
  const again = await area.preview("mem:bob/b")
  assert.equal(again.replaces?.version, "1.0.0")
  assert.equal(await code(area.install(again, ann)), "updates-not-supported")
  await host.close()
})

test("a valid replacement is refused before its archive is stored and the original remains useful", async (t) => {
  const given = data()
  const stored: string[] = []
  const host = await open({ ...given, files: { ...given.files, put: async (digest, files) => {
    stored.push(digest)
    await given.files.put(digest, files)
  } } })
  t.after(async () => { assert.equal((await host.close()).complete, true) })
  const area = await host.area("notes")
  const original = await area.preview("mem:acme/a")
  await area.install(original, ann)
  const before = await area.list()
  assert.equal(await area.call(write, { text: "kept" }, ann), "kept")

  given.archives.set("acme/a", archiveOf("acme/a", { version: "2.0.0" }))
  const replacement = await area.preview("mem:acme/a")
  assert.equal(replacement.manifest.version, "2.0.0")
  assert.notEqual(replacement.digest, original.digest)
  assert.deepEqual(replacement.replaces, { version: "1.0.0", revision: await revisionOf(area, "acme/a") })
  assert.deepEqual(replacement.missing, [])
  await assert.rejects(area.install(replacement, ann), { name: "HostError", code: "updates-not-supported" })

  assert.deepEqual(stored, [original.digest])
  assert.deepEqual(await area.list(), before)
  assert.equal(await area.call(write, {}, ann), "kept")
})

test("the first area fails with the storage and the next call succeeds", async () => {
  const given = data()
  let failing = true
  const storage: Data["storage"] = {
    ...given.storage,
    list: async (kind, range) => {
      if (failing) {
        failing = false
        throw new Error("disk")
      }
      return given.storage.list(kind, range)
    },
  }
  const host = await open({ ...given, storage })
  assert.equal(await code(host.area("notes")), "storage-failed")
  const area = await host.area("notes")
  assert.equal(await host.area("notes"), area)
  await host.close()
})

test("an area id that cannot be a key is refused", async () => {
  const host = await open(data())
  for (const id of ["", "x".repeat(201), "a\ud800"]) {
    assert.equal(await code(host.area(id)), "bad-area", JSON.stringify(id))
  }
  await host.close()
})

test("close waits for the running install and every method is refused afterwards", async () => {
  const given = data()
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  const files: Data["files"] = {
    ...given.files,
    put: async (digest, content) => {
      reached.resolve()
      await released.promise
      await given.files.put(digest, content)
    },
  }
  const host = await open({ ...given, files })
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a")
  const installing = area.install(preview, ann)
  await reached.promise
  let closed = false
  const closing = host.close().then((report) => {
    closed = true
    return report
  })
  assert.equal(closed, false)
  released.resolve()
  assert.deepEqual((await installing).started, ["acme/a"])
  assert.deepEqual(await closing, { complete: true, settled: true, debts: [] })

  const refused = [
    host.area("notes"), host.close(), area.preview("mem:acme/a"), area.install(preview, ann),
    area.enable("acme/a", 1, ann), area.disable("acme/a", 1, ann), area.remove("acme/a", 1, "keep", ann), area.choose(place, undefined, ann),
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
  await area.remove("acme/a", await revisionOf(area, "acme/a"), "keep", ann)
  await install(area, "acme/a")
  assert.equal(await area.call(write, {}, ann), "kept")
  await area.remove("acme/a", await revisionOf(area, "acme/a"), "delete", ann)
  await install(area, "acme/a")
  assert.equal(await area.call(write, {}, ann), "empty")
  assert.ok((await area.relations()).explain("plugin:acme/a").items.length > 0, note)
  await host.close()
})
