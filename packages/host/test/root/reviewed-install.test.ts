import assert from "node:assert/strict"
import test from "node:test"
import { oneOwner } from "../../src/index.ts"
import { ann, archiveOf, code, data, open, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"

test("reviewed install executes the installed plugin and replay never restarts it", async (t) => {
  const given = data()
  let loads = 0
  const files: Data["files"] = { ...given.files, load: async (...args) => {
    loads += 1
    return given.files.load(...args)
  } }
  const host = await open({ ...given, files })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a", ann)
  assert.notEqual(preview.operation, preview.preview)
  assert.equal(loads, 0)
  const installed = await area.install(preview.preview, ann)
  assert.equal(installed.operation, preview.operation)
  assert.equal(installed.status, "selected")
  assert.equal(await area.call(write, { text: "reviewed" }, ann), "reviewed")
  const loaded = loads
  assert.ok(loaded > 0)
  const revision = (await area.list()).find((item) => item.plugin === "acme/a")?.revision
  const replay = await area.install(preview.preview, ann)
  assert.equal(replay.operation, preview.operation)
  assert.equal(replay.status, "selected")
  assert.equal((await area.list()).find((item) => item.plugin === "acme/a")?.revision, revision)
  assert.equal(await area.call(write, {}, ann), "reviewed")
  assert.equal(loads, loaded)
  assert.equal((await area.operation("acme/a", preview.operation, ann)).status, "selected")
})

test("an authorized different manager cannot submit another person's review", async (t) => {
  const given = data()
  const managers: NonNullable<Data["rights"]> = { ...oneOwner(ann.id), may: async (_subject, _area, questions) => questions.map(() => true) }
  let puts = 0
  const files: Data["files"] = { ...given.files, put: async (...args) => { puts += 1; await given.files.put(...args) } }
  const host = await open({ ...given, rights: managers, files })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a", ann)
  assert.equal(await code(area.install(preview.preview, { kind: "person", id: "bob" })), "review-mismatch")
  assert.equal(puts, 0)
  assert.deepEqual(await area.list(), [])
  assert.equal((await area.install(preview.preview, ann)).status, "selected")
  assert.equal(puts, 1)
})

test("a changed archive invalidates the review before any protected file write", async (t) => {
  const given = data()
  let puts = 0
  const files: Data["files"] = { ...given.files, put: async (...args) => { puts += 1; await given.files.put(...args) } }
  const host = await open({ ...given, files })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  const preview = await area.preview("mem:acme/a", ann)
  given.archives.set("acme/a", archiveOf("acme/a", { title: "changed after review" }))
  assert.equal(await code(area.install(preview.preview, ann)), "revision-changed")
  assert.equal(puts, 0)
  assert.deepEqual(await area.list(), [])
})


test("a settled artifact write failure rejects only its attempt and a fresh review can install", async (t) => {
  const given = data()
  let puts = 0
  const files: Data["files"] = { ...given.files, put: async (...args) => {
    puts += 1
    if (puts === 1) throw new Error("disk temporarily unavailable")
    await given.files.put(...args)
  } }
  const host = await open({ ...given, files })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  const first = await area.preview("mem:acme/a", ann)
  const refused = await area.install(first.preview, ann)
  assert.equal(refused.status, "refused")
  assert.ok(refused.status === "refused")
  assert.equal(refused.code, "artifact-write-failed")
  assert.deepEqual(await area.list(), [])
  assert.equal((await area.install(first.preview, ann)).status, "refused")
  assert.equal(puts, 1)
  const fresh = await area.preview("mem:acme/a", ann)
  assert.notEqual(fresh.operation, first.operation)
  assert.equal((await area.install(fresh.preview, ann)).status, "selected")
  assert.equal(puts, 2)
  assert.equal((await area.operation("acme/a", first.operation, ann)).status, "refused")
})
