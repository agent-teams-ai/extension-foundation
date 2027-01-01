import assert from "node:assert/strict"
import test from "node:test"
import { defineStep } from "@extension-foundation/core"
import { ann, archiveOf, code, data, install, note, open, write } from "./host-support.ts"

test("rollback keeps current data from retained artifacts offline and forward update reconciles the later branch", async t => {
  const given = data(), host = await open(given)
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  await area.call(write, { text: "before" }, ann)
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0" }))
  const update = await area.preview("mem:acme/a", ann)
  assert.equal((await area.update(update.preview, ann)).status, "selected")
  await area.call(write, { text: "after" }, ann)
  given.archives.clear()
  const review = await area.previewRollback("acme/a", ann)
  assert.deepEqual(review.choices, ["keep"])
  assert.equal(review.rollback.to, "1.0.0")
  const rolled = await area.rollback(review.preview, ann, "keep")
  assert.equal(rolled.status, "selected")
  assert.equal(rolled.operation, review.operation)
  assert.equal(await area.call(write, {}, ann), "after")
  assert.equal((await area.list()).find(value => value.plugin === "acme/a")?.version, "1.0.0")
  assert.equal((await area.rollback(review.preview, ann, "keep")).operation, review.operation)
  await area.call(write, { text: "edited while old" }, ann)
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.2.0" }))
  const forward = await area.preview("mem:acme/a", ann)
  assert.equal(forward.update?.data.set, "copy")
  assert.equal((await area.update(forward.preview, ann)).status, "selected")
  assert.equal(await area.call(write, {}, ann), "edited while old")
})

for (const oneWay of [false, true]) test(`rollback offers a true before-update snapshot and refuses an unoffered inverse, oneWay=${oneWay}`, async t => {
  const given = data()
  const conversion = defineStep<string, string>({ up: (value: string) => value, down: oneWay ? "not-possible" : (value: string) => value, examples: ["before"] })
  const files = { ...given.files, load: async (digest: string, path: string) => path === "steps/upgrade.js" ? { default: conversion } : given.files.load(digest, path) }
  const host = await open({ ...given, files })
  t.after(async () => { await host.close() })
  const area = await host.area("notes")
  await install(area, "acme/a")
  await area.call(write, { text: "before" }, ann)
  given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0", state: [{ id: note, value: { type: "string" }, initial: "empty", keep: "always", for: "everyone", allow: [],
    steps: [{ name: "upgrade", file: "steps/upgrade.js", ...(oneWay ? { oneWay: true as const } : {}) }] }] },
  { "steps/upgrade.js": new TextEncoder().encode("export default {}") }))
  const update = await area.preview("mem:acme/a", ann)
  assert.equal(update.update?.data.set, "copy")
  assert.equal((await area.update(update.preview, ann)).status, "selected")
  await area.call(write, { text: "after" }, ann)
  const review = await area.previewRollback("acme/a", ann)
  assert.deepEqual(review.choices, oneWay ? ["before-update"] : ["keep", "before-update"])
  if (oneWay) assert.equal(await code(area.rollback(review.preview, ann, "keep")), "review-mismatch")
  assert.equal((await area.rollback(review.preview, ann, "before-update")).status, "selected")
  assert.equal(await area.call(write, {}, ann), "before")
  assert.equal(await code(area.rollback(review.preview, ann, "keep")), "review-mismatch")
})
