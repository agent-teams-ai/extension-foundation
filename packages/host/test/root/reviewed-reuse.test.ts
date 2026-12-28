import { oneOwner } from "../../src/index.ts"
import assert from "node:assert/strict"
import test from "node:test"
import { withFeature } from "../features/installations/support.ts"
import { ann, archiveOf, code, data, install, open, remove, write } from "./host-support.ts"

const range = { from: "notes/", to: "notes0" }, origin = "https://api.example.test"
const settings = [
  { name: "label", kind: "value" as const, title: "Label", for: "person" as const, schema: { type: "string" }, default: "initial" },
  { name: "token", kind: "secret" as const, title: "Token", for: "person" as const, sendTo: [origin] },
]
const selected = async (given: ReturnType<typeof data>) => {
  const record = await given.storage.read("installation", "notes/acme%2Fa/")
  assert.ok(record && typeof record.value === "object" && record.value !== null && "installationId" in record.value && "data" in record.value)
  assert.equal(typeof record.value.installationId, "string")
  assert.equal(typeof record.value.data, "string")
  return { installationId: String(record.value.installationId), data: String(record.value.data) }
}

test("explicit reviewed reuse copies ordinary data/settings into a new installation without tokens or grants", async t => {
  const given = data(), refs: string[] = []
  given.archives.set("acme/a", archiveOf("acme/a", { settings }))
  const secrets = { ...given.secrets, put: async (ref: string, value: string) => { refs.push(ref); await given.secrets.put(ref, value) } }
  const host = await open({ ...given, secrets })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  const old = await selected(given)
  await area.call(write, { text: "retained data" }, ann)
  await area.saveSettings("acme/a", { label: "retained setting", token: "synthetic credential" }, ann, { token: [origin] })
  await remove(area, "acme/a", "keep")
  assert.equal(refs.length, 1)
  assert.equal(await given.secrets.get(refs[0]!), undefined)
  const review = await area.preview("mem:acme/a", ann)
  assert.deepEqual(review.choices, ["reuse"])
  assert.equal(review.reuse?.data.set, "copy")
  assert.deepEqual(review.reuse?.clears, ["old-namespace", "tokens", "grants"])
  assert.equal(await code(area.install(review.preview, ann, "fresh")), "review-mismatch")
  const reused = await area.install(review.preview, ann, "reuse")
  assert.equal(reused.status, "selected")
  assert.equal(reused.operation, review.operation)
  const fresh = await selected(given)
  assert.notEqual(fresh.installationId, old.installationId)
  assert.notEqual(fresh.data, old.data)
  assert.equal(await area.call(write, {}, ann), "retained data")
  assert.equal((await area.settings("acme/a", ann)).label, "retained setting")
  assert.equal(refs.length, 1)
  assert.deepEqual((await area.permissions("acme/a", ann)).grants, [])
  assert.deepEqual(await given.storage.list("archive", range), [])
  assert.equal((await area.install(review.preview, ann, "reuse")).operation, review.operation)
  assert.deepEqual(await selected(given), fresh)
})

test("actual staging finishes before settings reuse while an independent native plugin keeps working", { timeout: 15_000 }, async t => {
  const given = data(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  const ping = "other/independent/ping"
  given.archives.set("acme/a", archiveOf("acme/a", { settings: settings.slice(0, 1) }))
  given.archives.set("other/independent", archiveOf("other/independent", { state: [], requires: [],
    contributes: [{ id: "other/independent/main", action: "handle", target: ping, fields: {}, uses: [], file: "logic/write.js" }],
    opens: { places: [], items: [], events: [], operations: [{ id: ping, exportName: "ping", input: {}, output: {}, allow: [], uses: [] }] } }))
  let armed = false, oldData = "", independentDigest = "", pings = 0, settingsCopies = 0
  const storage = { ...given.storage, save: async (record: Parameters<typeof given.storage.save>[0]) => {
    if (record.kind === "settings" && typeof record.value === "object" && record.value !== null && "reuse" in record.value) settingsCopies += 1
    if (armed && record.kind === "state" && record.key.startsWith("notes/acme%2Fa/") && !record.key.includes(encodeURIComponent(oldData))) {
      armed = false; entered.resolve(); await release.promise
    }
    return given.storage.save(record)
  } }
  const files = { ...given.files, load: async (digest: string, path: string) => {
    const loaded = await given.files.load(digest, path)
    return digest === independentDigest ? { run: () => ++pings } : loaded
  } }
  const host = await open({ ...given, storage, files })
  t.after(async () => { release.resolve(); await host.close() })
  const area = await host.area("notes"), independent = await area.preview("mem:other/independent", ann)
  independentDigest = independent.digest
  assert.equal((await area.install(independent.preview, ann)).status, "selected")
  await install(area, "acme/a")
  await area.call(write, { text: "copied only after stage" }, ann)
  await area.saveSettings("acme/a", { label: "copied settings" }, ann)
  oldData = (await selected(given)).data
  await remove(area, "acme/a", "keep")
  const review = await area.preview("mem:acme/a", ann)
  armed = true
  const copying = area.install(review.preview, ann, "reuse")
  await entered.promise
  assert.equal(settingsCopies, 0)
  assert.equal(await area.call(ping, {}, ann), 1)
  release.resolve()
  assert.equal((await copying).status, "selected")
  assert.equal(settingsCopies, 1)
  assert.equal(await area.call(ping, {}, ann), 2)
  assert.equal(await area.call(write, {}, ann), "copied only after stage")
})

test("lost old-namespace cleanup leaves the selected result and a durable archive handoff retried on cold open", async t => {
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { settings: settings.slice(0, 1) }))
  let oldId = "", fail = false, puts = 0
  const files = { ...given.files, put: async (...args: Parameters<typeof given.files.put>) => { puts += 1; await given.files.put(...args) } }
  const storage = { ...given.storage, remove: async (...args: Parameters<typeof given.storage.remove>) => {
    if (fail && args[0] === "settings" && args[1].includes(encodeURIComponent(oldId))) { fail = false; throw new Error("old namespace cleanup unavailable") }
    return given.storage.remove(...args)
  } }
  const first = await open({ ...given, storage, files })
  t.after(async () => { await first.close() })
  const area = await first.area("notes")
  await install(area, "acme/a")
  oldId = (await selected(given)).installationId
  await area.call(write, { text: "survives handoff restart" }, ann)
  await area.saveSettings("acme/a", { label: "survives namespace retry" }, ann)
  await remove(area, "acme/a", "keep")
  const review = await area.preview("mem:acme/a", ann)
  fail = true
  assert.equal((await area.install(review.preview, ann, "reuse")).status, "selected")
  const current = await selected(given)
  assert.equal((await given.storage.list("archive", range)).length, 1)
  assert.equal(await code(area.preview("mem:acme/a", ann)), "cleanup-pending")
  const closed = await first.close()
  assert.equal(closed.complete, false)
  assert.equal(closed.settled, true)
  const written = puts
  given.archives.clear()
  const fresh = given.reopenStorage()
  const reopened = await open({ ...given, storage: fresh, files })
  t.after(async () => { await reopened.close() })
  const restored = await reopened.area("notes")
  const observed = await fresh.read("installation", "notes/acme%2Fa/")
  assert.ok(observed)
  await assert.rejects(given.storage.save({ kind: "installation", key: observed.key, expected: observed.revision, value: observed.value }), /storage writer fenced/u)
  assert.deepEqual(await fresh.read("installation", observed.key), observed)
  assert.deepEqual(await selected({ ...given, storage: fresh }), current)
  assert.deepEqual(await fresh.list("archive", range), [])
  assert.equal(puts, written)
  assert.equal((await restored.operation("acme/a", review.operation, ann)).status, "selected")
  assert.equal(await restored.call(write, {}, ann), "survives handoff restart")
  assert.equal((await restored.settings("acme/a", ann)).label, "survives namespace retry")
})

test("rejected vacant reuse retains its exact settings/data cleanup obligation through failure and restart", async t => {
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { settings: settings.slice(0, 1) }))
  let allowed = true, rejectCopy = true, failCleanup = false, cleanupFailed = false
  const rights = { ...oneOwner(ann.id), may: async (_by: unknown, _area: string, questions: readonly unknown[]) => questions.map(() => allowed) }
  const wrapped = (base: ReturnType<typeof data>["storage"]) => ({ ...base,
    save: async (record: Parameters<typeof base.save>[0]) => {
      const result = await base.save(record)
      if (rejectCopy && record.kind === "settings" && typeof record.value === "object" && record.value !== null && "reuse" in record.value) {
        rejectCopy = false; allowed = false
      }
      return result
    },
    remove: async (...args: Parameters<typeof base.remove>) => {
      if (failCleanup && args[0] === "settings") { failCleanup = false; cleanupFailed = true; throw new Error("target namespace cleanup unavailable") }
      return base.remove(...args)
    },
  })
  const jobs = () => withFeature(given.reopenStorage(), ({ sets }) => sets.pendingCleanup("notes"))
  const first = await open({ ...given, storage: wrapped(given.storage), rights })
  t.after(async () => { await first.close() })
  const area = await first.area("notes")
  await install(area, "acme/a")
  const source = await selected(given)
  await area.call(write, { text: "source data stays" }, ann)
  await area.saveSettings("acme/a", { label: "source setting stays" }, ann)
  await remove(area, "acme/a", "keep")
  const review = await area.preview("mem:acme/a", ann)
  assert.equal(await code(area.install(review.preview, ann, "reuse")), "not-allowed")
  allowed = true
  assert.equal((await area.operation("acme/a", review.operation, ann)).status, "refused")
  assert.deepEqual(await area.list(), [])
  assert.equal((await first.close()).complete, false)
  const owed = await jobs()
  assert.equal(owed.length, 1)
  assert.equal(owed[0]!.target.attemptId, review.operation)
  const target = owed[0]!.target
  assert.notEqual(target.installationId, source.installationId)
  failCleanup = true
  const second = await open({ ...given, storage: wrapped(given.reopenStorage()), rights })
  t.after(async () => { await second.close() })
  await second.area("notes")
  assert.equal(cleanupFailed, true)
  assert.equal((await second.close()).complete, false)
  assert.deepEqual(await jobs(), owed)
  const third = await open({ ...given, storage: wrapped(given.reopenStorage()), rights })
  t.after(async () => { await third.close() })
  const restored = await third.area("notes")
  const currentSettings = await given.storage.list("settings", range)
  assert.equal(currentSettings.some(row => row.key.includes(encodeURIComponent(target.installationId))), false)
  assert.equal(currentSettings.some(row => row.key.includes(encodeURIComponent(source.installationId))), true)
  assert.equal((await given.storage.list("state", range)).some(row => row.key.includes(encodeURIComponent(target.data))), false)
  assert.equal((await given.storage.list("state", range)).some(row => row.key.includes(encodeURIComponent(source.data))), true)
  const fresh = await restored.preview("mem:acme/a", ann)
  assert.notEqual(fresh.operation, review.operation)
  assert.equal((await restored.install(fresh.preview, ann, "reuse")).status, "selected")
  assert.equal(await restored.call(write, {}, ann), "source data stays")
  assert.equal((await restored.settings("acme/a", ann)).label, "source setting stays")
  assert.equal((await third.close()).complete, true)
  assert.deepEqual(await jobs(), [])
})
