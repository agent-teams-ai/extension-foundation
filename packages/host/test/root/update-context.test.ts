import assert from "node:assert/strict"
import test from "node:test"
import { oneOwner } from "../../src/index.ts"
import { ann, archiveOf, code, data, install, open, place } from "./host-support.ts"

test("changing choices inside the final native publication authorization fences the old review and permits a fresh attempt", { timeout: 15_000 }, async t => {
  const given = data(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let block = false, puts = 0
  const rights = { ...oneOwner(ann.id), may: async (_by: unknown, _area: string, questions: readonly unknown[]) => {
    if (block) { block = false; entered.resolve(); await release.promise }
    return questions.map(() => true)
  } }
  const files = { ...given.files, put: async (...args: Parameters<typeof given.files.put>) => {
    await given.files.put(...args)
    puts += 1
    if (puts === 2) block = true
  } }
  const host = await open({ ...given, rights, files })
  t.after(async () => { release.resolve(); await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  const review = await area.preview("mem:acme/a", ann), updating = area.update(review.preview, ann)
  await entered.promise
  await area.order(place, ["acme/a/tab"], ann)
  release.resolve()
  const refused = await updating
  assert.equal(refused.status, "refused")
  if (refused.status === "refused") assert.equal(refused.code, "revision-changed")
  assert.equal((await area.list()).find(item => item.plugin === "acme/a")?.version, "1.0.0")
  const fresh = await area.preview("mem:acme/a", ann)
  assert.notEqual(fresh.operation, review.operation)
  assert.equal((await area.update(fresh.preview, ann)).status, "selected")
})

test("management revoked during the new update planning reads prevents review disclosure", { timeout: 15_000 }, async t => {
  const given = data(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let armed = false, reads = 0, allowed = true
  const storage = { ...given.storage, read: async (...args: Parameters<typeof given.storage.read>) => {
    if (armed && args[0] === "manifest" && ++reads === 2) { entered.resolve(); await release.promise }
    return given.storage.read(...args)
  } }
  const rights = { ...oneOwner(ann.id), may: async (_by: unknown, _area: string, questions: readonly unknown[]) => questions.map(() => allowed) }
  const host = await open({ ...given, storage, rights })
  t.after(async () => { release.resolve(); await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  armed = true
  const review = area.preview("mem:acme/a", ann)
  await entered.promise
  allowed = false
  release.resolve()
  assert.equal(await code(review), "not-allowed")
})
