import assert from "node:assert/strict"
import test from "node:test"
import { defineOperation, operationShape, type Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { ann, archiveOf, code, data, install, open, write } from "./host-support.ts"
import { bound, fixture, info, installed, opened, p1 } from "./permission-support.ts"

const input = Type.Object({ text: Type.Optional(Type.String()) })
const output = Type.String()
const correct = defineOperation("acme/a/write", { input, output })
const wrong = defineOperation("acme/a/write", { input: Type.Object({ text: Type.Number() }), output })

test("typed app call checks the selected operation shape and preserves dynamic calls", async () => {
  const given = data()
  const shape = operationShape(correct)
  given.archives.set("acme/a", archiveOf("acme/a", { opens: {
    places: [], items: [], events: [], operations: [{ id: write, exportName: "write", input: shape.input, output: shape.output, allow: [], uses: [] }],
  } }))
  const host = await open(given)
  try {
    const area = await host.area("notes")
    await install(area, "acme/a")
    const answer: string = await area.callTyped(correct, { text: "typed" }, ann)
    assert.equal(answer, "typed")
    assert.equal(await code(area.callTyped(wrong, { text: 42 }, ann)), "failed")
    assert.equal(await area.call(write, { text: "dynamic" }, ann), "dynamic")
    const bound = defineOperation("acme/a/write", { input: Type.Object({ id: Type.String() }), output: Type.String(), object: "id" }).on({ id: "id" })
    // @ts-expect-error bound needs are not operation descriptors
    if (false) await area.callTyped(bound, { id: "p1" }, ann)
    // @ts-expect-error a bare operation ID is not a descriptor
    if (false) await area.callTyped({ op: write }, {}, ann)
    // @ts-expect-error input follows the operation descriptor
    if (false) await area.callTyped(correct, { text: 42 }, ann)
  } finally {
    await host.close()
  }
})

test("typed calls use the current generation after update", async () => {
  const given = data()
  const shape = operationShape(correct)
  const opened = (entry: typeof shape) => ({ places: [], items: [], events: [], operations: [
    { id: write, exportName: "write", input: entry.input, output: entry.output, allow: [], uses: [] },
  ] })
  given.archives.set("acme/a", archiveOf("acme/a", { opens: opened(shape) }))
  const host = await open(given)
  try {
    const area = await host.area("notes")
    await install(area, "acme/a")
    assert.equal(await area.callTyped(correct, { text: "before" }, ann), "before")
    const changed = operationShape(wrong)
    given.archives.set("acme/a", archiveOf("acme/a", { version: "1.1.0", opens: opened(changed) }))
    const preview = await area.preview("mem:acme/a", ann)
    assert.equal((await area.update(preview.preview, ann)).status, "selected")
    assert.equal(await code(area.callTyped(correct, { text: "old" }, ann)), "failed")
  } finally {
    await host.close()
  }
})


test("typed app calls retain the operation handler's permission denial", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  try {
    await installed(area)
    const operation = defineOperation("acme/a/write", { input: Type.Object({
      projectId: Type.Optional(Type.String()), text: Type.Optional(Type.String()),
    }), output: Type.Unsafe<Json>({}) })
    assert.equal(await code(area.callTyped(operation, { projectId: "p1", text: "denied" }, ann)), "denied")
    assert.deepEqual(given.sent, [])
  } finally {
    await host.close()
  }
})

test("the first open-object snapshot reaches the actual read authorization", async () => {
  const given = fixture(bound, { capability: { ...info, effect: "read" } })
  const { host, area } = await opened(given)
  try {
    await installed(area)
    const operation = defineOperation("acme/a/write", { input: Type.Object({
      projectId: Type.Optional(Type.String()), text: Type.Optional(Type.String()),
    }), output: Type.Unsafe<Json>({}) })
    for (const kind of ["dynamic", "typed"] as const) {
      let reads = 0
      const options = { get open() { reads += 1; return reads === 1 ? [p1] : [] } }
      const value = kind === "dynamic" ? await area.call(write, { projectId: "p1", text: kind }, ann, options)
        : await area.callTyped(operation, { projectId: "p1", text: kind }, ann, options)
      assert.deepEqual(value, {})
      assert.equal(reads, 1)
    }
    assert.equal(given.sent.length, 2)
  } finally { await host.close() }
})
