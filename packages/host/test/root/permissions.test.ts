import assert from "node:assert/strict"
import test from "node:test"
import type { Json, Manifest, NeedUse } from "@extension-foundation/core"
import { HostError } from "../../src/index.ts"
import type { Area, CapabilityInfo, PluginHistory, PluginStorage, Subject } from "../../src/index.ts"
import { ann, archiveOf, code, data, open, revisionOf, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"

const bob: Subject = { kind: "person", id: "bob" }
const robot: Subject = { kind: "service", id: "robot" }
const text = { type: "string" } as const
const info: CapabilityInfo = {
  id: "app/notes.add",
  effect: "send",
  input: { type: "object", properties: { project: text, text }, required: ["project", "text"] },
  output: { type: "object" },
  contract: "notes-add-1",
  object: { type: "app/project", id: ["project"] },
}
const p1 = { type: "app/project", id: ["p1"] } as const
const caller = "acme/a/main"

const shape = (uses: readonly NeedUse[]): Partial<Manifest> => ({
  needs: [{ id: info.id, contract: info.contract }],
  contributes: [{ id: caller, action: "handle", target: write, fields: {}, uses, file: "logic/write.js" }],
  opens: {
    places: [], items: [], events: [],
    operations: [{
      id: write, exportName: "write", output: {}, allow: [], uses: [],
      input: { type: "object", properties: { projectId: { type: "string" }, text: { type: "string" } } },
    }],
  },
  settings: [
    { name: "label", kind: "value", title: "Label", for: "everyone", schema: { type: "string" }, default: "a" },
  ],
})
const bound = shape([{ id: info.id, on: { project: "projectId" } }])

interface Fixture extends Data {
  readonly sent: Json[]
  /** Every value that was ever saved. */
  readonly saved: string[]
  /** The kinds of the records that were removed, in order. */
  readonly removed: string[]
  readonly down: { history: boolean }
}

const fixture = (manifest: Partial<Manifest> = bound): Fixture => {
  const base = data()
  const sent: Json[] = []
  const saved: string[] = []
  const removed: string[] = []
  const down = { history: false }
  const storage: PluginStorage = {
    ...base.storage,
    save: async (record) => {
      saved.push(JSON.stringify(record.value))
      return base.storage.save(record)
    },
    remove: async (kind, key, expected) => {
      removed.push(kind)
      return base.storage.remove(kind, key, expected)
    },
  }
  const history: PluginHistory = {
    ...base.history,
    append: async (line) => {
      if (down.history) {
        throw new Error("history is down")
      }
      return base.history.append(line)
    },
  }
  base.archives.set("acme/a", archiveOf("acme/a", manifest))
  const run = async (input: { readonly projectId: string; readonly text: string }, ctx: {
    readonly notes: { readonly add: (given: Json) => Promise<Json> }
  }) => {
    await ctx.notes.add({ project: input.projectId, text: input.text })
    return {}
  }
  const files = { ...base.files, load: async () => ({ run }) }
  const capabilities = {
    list: () => [info],
    run: async (_id: string, input: Json) => {
      sent.push(input)
      return {}
    },
  }
  return { ...base, storage, history, files, capabilities, sent, saved, removed, down }
}

const opened = async (given: Fixture) => {
  const host = await open(given)
  return { host, area: await host.area("notes") }
}
const installed = async (area: Area) => area.install(await area.preview("mem:acme/a"), ann)
const post = (area: Area, projectId = "p1", text = "hello") => area.call(write, { projectId, text }, ann)
const only = async (area: Area) => {
  const { items } = await area.questions(ann)
  assert.equal(items.length, 1)
  return items[0]!
}
const allowP1 = { contribution: caller, target: info.id, object: p1, lasts: "always" } as const

test("a call without a grant is refused and asked; the answer lets the next call through", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a")
  assert.deepEqual(preview.problems, [])
  assert.deepEqual(preview.permissions.filter((item) => item.kind === "need").map((item) => item.target), [info.id])
  await area.install(preview, ann)
  const words = post(area, "p1", "private words")
  await assert.rejects(words, (error) => error instanceof HostError && error.retry === "after-grant")
  assert.equal(await code(words), "denied")
  assert.deepEqual(given.sent, [])
  const question = await only(area)
  assert.deepEqual([question.target, question.items.map((item) => item.object)], [info.id, [p1]])
  assert.deepEqual((await area.questions(bob)).items, [])
  assert.equal(await code(area.answer(question, "always", bob)), "not-allowed")
  assert.equal(await code(area.answer(question, "always", robot)), "not-allowed")
  await area.answer(question, "always", ann)
  assert.equal(await code(area.answer(question, "no", ann)), "gone")
  assert.equal(await code(post(area)), "done")
  assert.equal(given.sent.length, 1)
  // Questions keep a digest of the input, never the text.
  assert.equal(given.saved.some((value) => value.includes("private words")), false)
  const { grants } = await area.permissions("acme/a", ann)
  assert.deepEqual((await area.permissions("acme/a", bob)).grants, [])
  assert.equal(await code(area.revoke("acme/a", grants.map((grant) => grant.id), bob)), "not-allowed")
  await area.revoke("acme/a", grants.map((grant) => grant.id), ann)
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("allow takes what the plugin asks for, and only that", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  await installed(area)
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, target: "app/other" }], ann)), "bad-value")
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, contribution: "acme/a/none" }], ann)), "bad-value")
  assert.equal(await code(area.allow("acme/a", [allowP1], robot)), "not-allowed")
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, everyone: true }], bob)), "not-allowed")
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(await code(post(area, "p2")), "denied")
  await area.objectRemoved(p1)
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("managing the area and its history take `host/manage`", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a")
  assert.equal(await code(area.install(preview, bob)), "not-allowed")
  await area.install(preview, ann)
  const revision = await revisionOf(area, "acme/a")
  for (const refused of [
    () => area.disable("acme/a", revision, bob), () => area.enable("acme/a", revision, bob),
    () => area.remove("acme/a", revision, "keep", bob), () => area.choose(write, caller, bob),
    () => area.order(write, [caller], bob), () => area.history({}, 10, bob),
    () => area.saveSettings("acme/a", { label: "b" }, bob), () => area.trust("acme/a", true, bob, true),
  ]) {
    assert.equal(await code(refused()), "not-allowed")
  }
  assert.equal(await code(area.saveSettings("acme/a", { label: "b" }, robot)), "not-allowed")
  await area.saveSettings("acme/a", { label: "b" }, ann)
  assert.deepEqual(await area.settings("acme/a", ann), { label: "b" })
  await area.trust("acme/a", true, ann)
  assert.deepEqual((await area.permissions("acme/a", ann)).trusted, ["person:ann"])
  assert.deepEqual((await area.permissions("acme/a", bob)).trusted, [])
  // Trust covers ordinary permissions only; this capability is important.
  assert.equal(await code(post(area)), "denied")
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(await code(area.history({}, 0, ann)), "bad-value")
  const activities = await area.history({ plugin: "acme/a" }, 10, ann)
  assert.equal(activities.length > 0, true)
  await host.close()
})

test("a decision that cannot be written stops the command, except taking a permission away", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a")
  given.down.history = true
  assert.equal(await code(area.install(preview, ann)), "storage-failed")
  assert.deepEqual(await area.list(), [])
  given.down.history = false
  await area.install(preview, ann)
  await area.allow("acme/a", [allowP1], ann)
  const { grants } = await area.permissions("acme/a", ann)
  given.down.history = true
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, object: "every" }], ann)), "storage-failed")
  assert.equal((await area.permissions("acme/a", ann)).grants.length, 1)
  await area.revoke("acme/a", grants.map((grant) => grant.id), ann)
  await area.disable("acme/a", await revisionOf(area, "acme/a"), ann)
  assert.deepEqual((await area.list()).map((view) => view.status), ["disabled"])
  await host.close()
})

test("a removed plugin leaves no grant and no question for the next one of its name", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  await installed(area)
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area, "p2")), "denied")
  given.removed.length = 0
  await area.remove("acme/a", await revisionOf(area, "acme/a"), "keep", ann)
  // Questions go first: an answer in between must not leave a grant.
  assert.ok(given.removed.indexOf("questions") < given.removed.indexOf("grants"), given.removed.join(" "))
  assert.deepEqual((await area.questions(ann)).items, [])
  await installed(area)
  assert.deepEqual((await area.permissions("acme/a", ann)).grants, [])
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("a need that names no object is refused at installation", async () => {
  const given = fixture(shape([{ id: info.id }]))
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a")
  assert.deepEqual(preview.problems.map((problem) => problem.code), ["need-without-object"])
  assert.equal(await code(area.install(preview, ann)), "need-problems")
  assert.deepEqual(await area.list(), [])
  await host.close()
})
