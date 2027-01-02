import assert from "node:assert/strict"
import test from "node:test"
import { oneOwner } from "../../src/index.ts"
import type { Area, Subject } from "../../src/index.ts"
import { ann, archiveOf, code, data, install, open, write } from "./host-support.ts"

const reviewer = "bob/b/review"
const other = "carol/c/review"
const replacement = (id: string) => ({ id, action: "replace" as const, target: write, fields: {}, uses: [], file: "logic/write.js" })

test("real Host guarded choice rejects stale restore and a newly selected generation", async () => {
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { opens: { places: [], items: [], events: [], operations: [{ id: write, exportName: "write", input: {}, output: {}, allow: ["replace"], uses: [] }] } }))
  given.archives.set("bob/b", archiveOf("bob/b", { contributes: [replacement(reviewer)] }))
  given.archives.set("carol/c", archiveOf("carol/c", { contributes: [replacement(other)] }))
  const host = await open(given)
  try {
    const area = await host.area("notes")
    await install(area, "acme/a"); await install(area, "bob/b"); await install(area, "carol/c")
    assert.equal(await code(area.inspectChoice(write, reviewer, { kind: "person", id: "outsider" })), "not-allowed")
    const aba = await area.inspectChoice(write, reviewer, ann)
    assert.deepEqual(aba.choices, ["use", "restore"])
    await area.choose(write, reviewer, ann)
    await area.choose(write, undefined, ann)
    assert.equal(await code(area.chooseReviewed(aba.preview, "restore", ann)), "stale-review")
    const shown = await area.inspectChoice(write, reviewer, ann)
    assert.equal(await code(area.chooseReviewed(shown.preview, "use", { kind: "person", id: "outsider" })), "not-allowed")
    await area.chooseReviewed(shown.preview, "use", ann)
    assert.equal(await code(area.chooseReviewed(shown.preview, "restore", ann)), "stale-review")
    const allowedRestore = await area.inspectChoice(write, undefined, ann)
    await area.chooseReviewed(allowedRestore.preview, "restore", ann)
    assert.equal((await area.inspectChoice(write, reviewer, ann)).selected, undefined)
    await area.chooseReviewed((await area.inspectChoice(write, reviewer, ann)).preview, "use", ann)
    const restore = await area.inspectChoice(write, undefined, ann)
    assert.equal(restore.selected, reviewer)
    const next = await area.inspectChoice(write, other, ann)
    await area.chooseReviewed(next.preview, "use", ann)
    assert.equal(await code(area.chooseReviewed(restore.preview, "restore", ann)), "stale-review")
    const beforeUpdate = await area.inspectChoice(write, reviewer, ann)
    given.archives.set("bob/b", archiveOf("bob/b", { version: "1.0.1", contributes: [replacement(reviewer)] }))
    const review = await area.preview("mem:bob/b", ann)
    const result = await area.update(review.preview, ann)
    assert.equal(result.status, "selected")
    assert.equal(await code(area.chooseReviewed(beforeUpdate.preview, "use", ann)), "stale-review")
    assert.equal((await area.inspectChoice(write, undefined, ann)).selected, other)
  } finally { await host.close() }
})

test("Actions eligibility admits a cross-plugin replacement of an opened item", async () => {
  const item = "acme/a/card", replacementId = "bob/b/card"
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { contributes: [{ id: item, action: "add", target: "acme/a/tabs", fields: {}, uses: [], views: [{ web: "views/tab.js", styles: "shared", html: false }] }], opens: { places: [], events: [], operations: [], items: [
    { id: item, exportName: "card", place: "acme/a/tabs", kind: "tab", input: {}, allow: ["replace"] },
  ] } }))
  given.archives.set("bob/b", archiveOf("bob/b", { contributes: [{ id: replacementId, action: "replace", target: item, fields: {}, uses: [], file: "logic/write.js" }] }))
  const host = await open(given)
  try {
    const area = await host.area("notes")
    await install(area, "acme/a"); await install(area, "bob/b")
    const snapshot = await area.inspectChoice(item, replacementId, ann)
    await area.chooseReviewed(snapshot.preview, "use", ann)
    assert.equal((await area.inspectChoice(item, undefined, ann)).selected, replacementId)
    assert.equal(area.items("acme/a/tabs").find(entry => entry.id === item)?.contribution, replacementId)
  } finally { await host.close() }
})


test("real connections refuse reference transfer, reuse and use after close", async () => {
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { opens: { places: [], items: [], events: [], operations: [{ id: write, exportName: "write", input: {}, output: {}, allow: ["replace"], uses: [] }] } }))
  given.archives.set("bob/b", archiveOf("bob/b", { contributes: [replacement(reviewer)] }))
  const host = await open({ ...given, rights: { ...oneOwner("ann"), may: async (subject, _area, questions) => questions.map(() => subject.id === "ann" || subject.id === "other") } })
  const connect = async (area: Area, by: Subject) => {
    let next = Promise.withResolvers<string>()
    const connection = await area.connect(by, text => next.resolve(text))
    const receive = async (message: object) => {
      const received = next.promise
      connection.receive(JSON.stringify(message))
      const result: { kind: string; code?: string; value?: { preview: string } } = JSON.parse(await received)
      next = Promise.withResolvers<string>()
      return result
    }
    assert.equal((await receive({ kind: "hello", format: 1 })).kind, "ready")
    return { connection, receive }
  }
  try {
    const area = await host.area("notes")
    await install(area, "acme/a"); await install(area, "bob/b")
    const first = await connect(area, ann), second = await connect(area, ann), other = await connect(area, { kind: "person", id: "other" })
    const elsewhere = await connect(await host.area("elsewhere"), ann)
    const inspect = await first.receive({ kind: "ask", id: 1, command: "inspectChoice", args: { target: write, contribution: reviewer } })
    assert.equal(inspect.kind, "answer")
    assert.ok(inspect.value)
    const preview = inspect.value.preview
    assert.equal((await second.receive({ kind: "ask", id: 1, command: "chooseReviewed", args: { preview, choice: "use" } })).code, "review-mismatch")
    assert.equal((await elsewhere.receive({ kind: "ask", id: 1, command: "chooseReviewed", args: { preview, choice: "use" } })).code, "stale-review")
    assert.equal((await other.receive({ kind: "ask", id: 1, command: "chooseReviewed", args: { preview, choice: "use" } })).code, "review-mismatch")
    assert.equal((await first.receive({ kind: "ask", id: 2, command: "chooseReviewed", args: { preview, choice: "use" } })).kind, "answer")
    assert.equal((await first.receive({ kind: "ask", id: 3, command: "chooseReviewed", args: { preview, choice: "use" } })).code, "stale-review")
    const restore = await first.receive({ kind: "ask", id: 4, command: "inspectChoice", args: { target: write } })
    assert.ok(restore.value)
    await first.connection.close()
    assert.equal((await second.receive({ kind: "ask", id: 2, command: "chooseReviewed", args: { preview: restore.value.preview, choice: "restore" } })).code, "stale-review")
    assert.equal((await area.inspectChoice(write, undefined, ann)).selected, reviewer)
    await second.connection.close(); await other.connection.close(); await elsewhere.connection.close()
  } finally { await host.close() }
})
