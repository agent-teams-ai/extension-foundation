import assert from "node:assert/strict"
import test from "node:test"
import { defineCollect } from "@extension-foundation/core"
import { Type } from "typebox"
import { applicationCollection } from "../../src/application-collection.ts"
import { ann, data, open } from "./host-support.ts"

const point = defineCollect("test/document/review", { input: Type.Object({ title: Type.String() }), output: Type.Object({ text: Type.String() }) })
test("application collection exists without plugins and calls its owner once", async () => {
  let count = 0
  const declaration = applicationCollection(point, { area: "notes", builtIn: { id: "test/document/builtin", run: async (input) => { count++; return { text: input.title } } }, order: [] })
  const host = await open({ ...data(), applicationCollections: [declaration] })
  try {
    const area = await host.area("notes")
    assert.deepEqual(await area.callTyped(point, { title: "draft" }, ann), [{ source: "test/document/builtin", status: "finding", value: { text: "draft" } }])
    assert.equal(count, 1)
  } finally { await host.close() }
})

test("application point rejects a conflicting owner and incompatible target before any author runs", async () => {
  const { archiveOf } = await import("./host-support.ts")
  let authors = 0
  const declaration = applicationCollection(point, { area: "notes", builtIn: { id: "test/document/builtin", run: async () => ({ text: "built-in" }) }, order: [] })
  const given = data()
  const bad = archiveOf("test/reviewer", { needs: [{ id: point.op, contract: `sha256:${"0".repeat(64)}` }],
    contributes: [{ id: "test/reviewer/author", action: "collect", target: point.op, fields: {}, uses: [], file: "logic/write.js" }] })
  const collision = archiveOf("test/document", { opens: { places: [], items: [], events: [], operations: [{ id: point.op,
    exportName: "review", input: {}, output: {}, allow: ["collect"], uses: [], readOnly: true }] }, contributes: [] })
  given.archives.set("test/reviewer", bad); given.archives.set("test/document", collision)
  const host = await open({ ...given, files: { ...given.files, load: async () => ({ run: async () => { authors++; return null } }) }, applicationCollections: [declaration] })
  try {
    const area = await host.area("notes")
    const incompatible = await area.preview("mem:test/reviewer", ann)
    assert.ok(incompatible.problems.some((problem) => problem.code === "incompatible-target"))
    const duplicate = await area.preview("mem:test/document", ann)
    assert.ok(duplicate.problems.some((problem) => problem.code === "name-taken"))
    assert.equal(authors, 0)
    assert.deepEqual(await area.callTyped(point, { title: "draft" }, ann), [{ source: "test/document/builtin", status: "finding", value: { text: "built-in" } }])
  } finally { await host.close() }
})

test("cancelled editor request cannot publish its late finding and a reopened draft works", async () => {
  let entered!: () => void
  let release!: () => void
  const started = new Promise<void>((resolve) => { entered = resolve })
  const gate = new Promise<void>((resolve) => { release = resolve })
  let settled = false
  const declaration = applicationCollection(point, { area: "notes", builtIn: { id: "test/document/builtin", run: async (input) => {
    if (input.title === "old") { entered(); await gate; settled = true }
    return { text: input.title }
  } }, order: [] })
  const host = await open({ ...data(), applicationCollections: [declaration] })
  try {
    const area = await host.area("notes")
    const controller = new AbortController()
    const old = area.callTyped(point, { title: "old" }, ann, { signal: controller.signal })
    await started
    controller.abort()
    await assert.rejects(old)
    assert.equal(settled, false)
    assert.deepEqual(await area.callTyped(point, { title: "new" }, ann), [{ source: "test/document/builtin", status: "finding", value: { text: "new" } }])
    release()
  } finally { release(); await host.close() }
  assert.equal(settled, true)
})

test("owner and built-in identity admission is scoped to the area", async () => {
  const { archiveOf } = await import("./host-support.ts")
  const owner = (area: string, text: string) => applicationCollection(point, { area, builtIn: {
    id: "test/document/builtin", run: async () => ({ text }),
  }, order: [] })
  const given = data()
  given.archives.set("test/document", archiveOf("test/document", { contributes: [{ id: "test/document/builtin", action: "collect",
    target: point.op, fields: {}, uses: [], file: "logic/write.js" }] }))
  const host = await open({ ...given, applicationCollections: [owner("a", "A"), owner("b", "B")] })
  try {
    const a = await host.area("a"), b = await host.area("b"), absent = await host.area("absent")
    for (const area of [a, b]) {
      const preview = await area.preview("mem:test/document", ann)
      assert.ok(preview.problems.some(({ code, at }) => code === "name-taken" && at === "test/document/builtin"))
    }
    const missing = await absent.preview("mem:test/document", ann)
    assert.ok(missing.problems.some(({ code }) => code === "incompatible-target"))
    assert.ok(!missing.problems.some(({ code }) => code === "name-taken"))
    assert.deepEqual(await a.callTyped(point, { title: "x" }, ann), [{ source: "test/document/builtin", status: "finding", value: { text: "A" } }])
    assert.deepEqual(await b.callTyped(point, { title: "x" }, ann), [{ source: "test/document/builtin", status: "finding", value: { text: "B" } }])
  } finally { await host.close() }
})

test("an installed author follows the selected area's point across refresh", async () => {
  const { archiveOf } = await import("./host-support.ts")
  const different = defineCollect("test/document/review", { input: Type.Object({ title: Type.String() }), output: Type.Object({ code: Type.Number() }) })
  const aPoint = applicationCollection(point, { area: "a", builtIn: { id: "test/document/builtin", run: async () => ({ text: "A" }) }, order: [] })
  const bPoint = applicationCollection(different, { area: "b", builtIn: { id: "test/document/builtin", run: async () => ({ code: 1 }) }, order: [] })
  const given = data()
  given.archives.set("test/reviewer", archiveOf("test/reviewer", { needs: [{ id: point.op, contract: aPoint.contract }],
    contributes: [{ id: "test/reviewer/author", action: "collect", target: point.op, fields: {}, uses: [], file: "logic/write.js" }] }))
  const host = await open({ ...given, applicationCollections: [aPoint, bPoint] })
  try {
    const a = await host.area("a"), b = await host.area("b"), absent = await host.area("absent")
    const preview = await a.preview("mem:test/reviewer", ann)
    assert.ok(!preview.problems.some(({ code }) => code === "incompatible-target"))
    await a.install(preview.preview, ann)
    assert.ok((await a.list()).some((entry) => entry.plugin === "test/reviewer"))
    assert.ok((await b.preview("mem:test/reviewer", ann)).problems.some(({ code }) => code === "incompatible-target"))
    assert.ok((await absent.preview("mem:test/reviewer", ann)).problems.some(({ code }) => code === "incompatible-target"))
    assert.deepEqual(await b.callTyped(different, { title: "x" }, ann), [{ source: "test/document/builtin", status: "finding", value: { code: 1 } }])
  } finally { await host.close() }
})
