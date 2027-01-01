import assert from "node:assert/strict"
import test from "node:test"
import { defineCollect, type Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { encode } from "../features/packages/support.ts"
import { ann, archiveOf, code, data, install, open } from "./host-support.ts"

const target = "acme/a/review"
const shape = { type: "object", properties: { title: { type: "string" } }, required: ["title"] } as const

test("real Calls and Access preserve a read-only neighbour when another reviewer requests send", async () => {
  const given = data()
  let sends = 0, riskyRuns = 0, safeRuns = 0
  const info = { id: "test/send", effect: "send" as const, input: {}, output: {}, contract: "send-v1" }
  const archive = archiveOf("acme/a", {
    needs: [{ id: info.id, contract: info.contract }], state: [],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input: shape, output: shape, allow: ["collect"], uses: [], readOnly: true }] },
    contributes: [
      { id: "acme/a/fast", action: "collect", target, fields: {}, uses: [], file: "logic/fast.js" },
      { id: "acme/a/risky", action: "collect", target, fields: {}, uses: [{ id: info.id }], file: "logic/risky.js" },
    ],
  }, { "logic/fast.js": encode("export const run = () => null"), "logic/risky.js": encode("export const run = () => null") })
  given.archives.set("acme/a", archive)
  const files = { ...given.files, load: async (_digest: string, path: string) => path.endsWith("fast.js")
    ? { run: async () => { safeRuns += 1; return { title: "safe" } } }
    : { run: async () => { riskyRuns += 1; return { title: "unsafe" } } } }
  const capabilities = { list: () => [info], run: async (_id: string, _input: Json) => { sends += 1; return null } }
  const host = await open({ ...given, files, capabilities })
  try {
    const area = await host.area("test")
    await install(area, "acme/a")
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [
      { source: "acme/a/fast", status: "finding", value: { title: "safe" } },
      { source: "acme/a/risky", status: "denied" },
    ])
    const typed = defineCollect(target, { input: Type.Object({ title: Type.String() }), output: Type.Object({ title: Type.String() }) })
    const results = await area.callTyped(typed, { title: "draft" }, ann)
    assert.deepEqual(results, [
      { source: "acme/a/fast", status: "finding", value: { title: "safe" } },
      { source: "acme/a/risky", status: "denied" },
    ])
    const wrong = defineCollect(target, { input: Type.Object({ title: Type.String() }), output: Type.Number() })
    assert.equal(await code(area.callTyped(wrong, { title: "draft" }, ann)), "failed")
    assert.equal(safeRuns, 2, "an incompatible descriptor must not invoke an author")
    // @ts-expect-error collection input is owned by the descriptor
    if (false) await area.callTyped(typed, { title: 1 }, ann)
    // @ts-expect-error a bare ID is not an application-call descriptor
    if (false) await area.callTyped({ op: target }, { title: "draft" }, ann)
    assert.equal(riskyRuns, 0)
    assert.equal(sends, 0)
  } finally { await host.close() }
})

test("a real one-time participation grant follows one root without blocking its confirmation", async () => {
  const given = data()
  const output = { type: "object", properties: { title: { type: "string" } }, required: ["title"] } as const
  given.archives.set("acme/a", archiveOf("acme/a", { state: [], contributes: [],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input: shape, output, allow: ["collect"], uses: [], readOnly: true }] } }))
  given.archives.set("bob/b", archiveOf("bob/b", {
    contributes: [{ id: "bob/b/review", action: "collect", target, fields: {}, uses: [], file: "logic/write.js" }],
    opens: { places: [], items: [], events: [], operations: [] },
  }))
  let runs = 0
  const files = { ...given.files, load: async () => ({ run: async () => { runs += 1; return { title: "advice" } } }) }
  const host = await open({ ...given, files })
  try {
    const area = await host.area("test")
    await install(area, "acme/a")
    await install(area, "bob/b")
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [{ source: "bob/b/review", status: "denied" }])
    const question = (await area.questions(ann)).items.find(item => item.target === target)
    assert.ok(question)
    await area.answer(question, "once", ann)
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [{ source: "bob/b/review", status: "finding", value: { title: "advice" } }])
    assert.equal(runs, 1)
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [{ source: "bob/b/review", status: "denied" }])
    assert.equal(runs, 1)
  } finally { await host.close() }
})

test("participation and nested read each consume once in the same root without losing authority", async () => {
  const given = data()
  const info = { id: "test/read", effect: "read" as const, input: shape, output: shape, contract: "read-v1" }
  given.archives.set("acme/a", archiveOf("acme/a", { state: [], contributes: [],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input: shape, output: shape, allow: ["collect"], uses: [], readOnly: true }] } }))
  given.archives.set("bob/b", archiveOf("bob/b", { needs: [{ id: info.id, contract: info.contract }],
    contributes: [{ id: "bob/b/review", action: "collect", target, fields: {}, uses: [{ id: info.id }], file: "logic/write.js" }],
    opens: { places: [], items: [], events: [], operations: [] },
  }))
  let reads = 0
  const capabilities = { list: () => [info], run: async (_id: string, input: Json) => { reads += 1; return input } }
  const files = { ...given.files, load: async () => ({ run: async (input: Json, ctx: { read: (value: Json) => Promise<Json> }) => ctx.read(input) }) }
  const host = await open({ ...given, files, capabilities })
  try {
    const area = await host.area("test")
    await install(area, "acme/a"); await install(area, "bob/b")
    const call = () => area.call(target, { title: "draft" }, ann)
    await call()
    const participation = (await area.questions(ann)).items.find(item => item.target === target)
    assert.ok(participation)
    await area.answer(participation, "session", ann)
    await call()
    const nested = (await area.questions(ann)).items.find(item => item.target === info.id)
    assert.ok(nested)
    assert.equal(nested.canAnswerOnce, true)
    await area.answer(nested, "once", ann)
    const current = await area.permissions("bob/b", ann)
    const participationGrants = current.grants.filter(grant => grant.target === target).map(grant => grant.id)
    assert.ok(participationGrants.length > 0)
    await area.revoke("bob/b", participationGrants, ann)
    await call()
    const again = (await area.questions(ann)).items.find(item => item.target === target)
    assert.ok(again)
    await area.answer(again, "once", ann)
    assert.deepEqual(await call(), [{ source: "bob/b/review", status: "finding", value: { title: "draft" } }])
    assert.equal(reads, 1)
    assert.deepEqual(await call(), [{ source: "bob/b/review", status: "denied" }])
    assert.equal(reads, 1)
  } finally { await host.close() }
})

test("a spent once receipt cannot serve a second root or survive an actual revoke while held", async () => {
  const given = data()
  given.archives.set("acme/a", archiveOf("acme/a", { state: [], contributes: [],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input: shape, output: shape, allow: ["collect"], uses: [], readOnly: true }] } }))
  given.archives.set("bob/b", archiveOf("bob/b", {
    contributes: [{ id: "bob/b/review", action: "collect", target, fields: {}, uses: [], file: "logic/write.js" }],
    opens: { places: [], items: [], events: [], operations: [] },
  }))
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let runs = 0
  const files = { ...given.files, load: async () => ({ run: async () => { runs += 1; entered.resolve(); await release.promise; return { title: "stale" } } }) }
  const host = await open({ ...given, files })
  let first: Promise<unknown> | undefined
  try {
    const area = await host.area("test")
    await install(area, "acme/a"); await install(area, "bob/b")
    const call = () => area.call(target, { title: "draft" }, ann)
    await call()
    const question = (await area.questions(ann)).items.find(item => item.target === target)
    assert.ok(question)
    await area.answer(question, "once", ann)
    first = call()
    await entered.promise
    assert.deepEqual(await call(), [{ source: "bob/b/review", status: "denied" }])
    const grants = (await area.permissions("bob/b", ann)).grants.filter(grant => grant.target === target)
    assert.ok(grants.length > 0)
    await area.revoke("bob/b", grants.map(grant => grant.id), ann)
    release.resolve()
    assert.deepEqual(await first, [])
    assert.equal(runs, 1)
  } finally { release.resolve(); await first?.catch(() => undefined); await host.close() }
})
