import assert from "node:assert/strict"
import test from "node:test"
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
    const shown = await area.inspectChoice(write, reviewer, ann)
    assert.equal(await code(area.chooseReviewed(shown, { kind: "person", id: "outsider" })), "not-allowed")
    await area.chooseReviewed(shown, ann)
    const allowedRestore = await area.inspectChoice(write, undefined, ann)
    await area.chooseReviewed(allowedRestore, ann)
    assert.equal((await area.inspectChoice(write, reviewer, ann)).selected, undefined)
    await area.chooseReviewed(await area.inspectChoice(write, reviewer, ann), ann)
    const restore = await area.inspectChoice(write, undefined, ann)
    assert.equal(restore.selected, reviewer)
    const next = await area.inspectChoice(write, other, ann)
    await area.chooseReviewed(next, ann)
    assert.equal(await code(area.chooseReviewed(restore, ann)), "stale-review")
    const beforeUpdate = await area.inspectChoice(write, reviewer, ann)
    given.archives.set("bob/b", archiveOf("bob/b", { version: "1.0.1", contributes: [replacement(reviewer)] }))
    const review = await area.preview("mem:bob/b", ann)
    const result = await area.update(review.preview, ann)
    assert.equal(result.status, "selected")
    assert.equal(await code(area.chooseReviewed(beforeUpdate, ann)), "stale-review")
    assert.equal((await area.inspectChoice(write, undefined, ann)).selected, other)
  } finally { await host.close() }
})
