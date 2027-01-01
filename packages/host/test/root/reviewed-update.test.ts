import assert from "node:assert/strict"
import test from "node:test"
import { oneOwner } from "../../src/index.ts"
import { ann, archiveOf, code, data, install, open, revisionOf, write } from "./host-support.ts"

test("opaque update uses native adoption, preserves data and replays the original operation", async t => {
  const given = data(), host = await open(given)
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  assert.equal(await area.call(write, { text: "kept through update" }, ann), "kept through update")
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  const review = await area.preview("mem:acme/a", ann)
  assert.deepEqual(review.choices, ["update"])
  assert.equal(review.update?.from, "1.0.0")
  assert.equal(review.update?.downgrade, false)
  assert.equal(await code(area.install(review.preview, ann)), "already-installed")
  const selected = await area.update(review.preview, ann)
  assert.equal(selected.operation, review.operation)
  assert.equal(selected.status, "selected")
  if (selected.status === "selected") assert.equal(selected.adoption, "matched")
  assert.equal(await area.call(write, {}, ann), "kept through update")
  const revision = await revisionOf(area, "acme/a")
  assert.equal((await area.update(review.preview, ann)).operation, review.operation)
  assert.equal(await revisionOf(area, "acme/a"), revision)
  assert.equal((await area.operation("acme/a", review.operation, ann)).status, "selected")
})

test("disabled update publishes the new selection without starting or enabling it", async t => {
  const given = data(), host = await open(given)
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  await area.disable("acme/a", await revisionOf(area, "acme/a"), ann)
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  const review = await area.preview("mem:acme/a", ann)
  assert.equal((await area.update(review.preview, ann)).status, "selected")
  const current = (await area.list()).find(item => item.plugin === "acme/a")
  assert.equal(current?.version, "1.1.0")
  assert.equal(current?.enabled, false)
  assert.equal(current?.status, "disabled")
})

test("revocation during actual artifact preparation denies publication and leaves the old data selected", { timeout: 15_000 }, async t => {
  const given = data(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let may = true, writes = 0
  const rights = { ...oneOwner(ann.id), may: async (_by: unknown, _area: string, questions: readonly unknown[]) => questions.map(() => may) }
  const files = { ...given.files, put: async (...args: Parameters<typeof given.files.put>) => {
    writes += 1
    if (writes === 2) { entered.resolve(); await release.promise }
    return given.files.put(...args)
  } }
  const host = await open({ ...given, rights, files })
  t.after(async () => { release.resolve(); await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  await area.call(write, { text: "old owner data" }, ann)
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  const review = await area.preview("mem:acme/a", ann), updating = area.update(review.preview, ann)
  await entered.promise
  may = false
  release.resolve()
  assert.equal(await code(updating), "not-allowed")
  may = true
  const outcome = await area.operation("acme/a", review.operation, ann)
  assert.equal(outcome.status, "refused")
  if (outcome.status === "refused") assert.equal(outcome.code, "not-allowed")
  assert.equal((await area.list()).find(item => item.plugin === "acme/a")?.version, "1.0.0")
  assert.equal(await area.call(write, {}, ann), "old owner data")
})
