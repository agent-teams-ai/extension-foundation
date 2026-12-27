import assert from "node:assert/strict"
import test from "node:test"
import { dataPlan, stateMapping } from "../../../src/features/manifest/index.ts"
import type { JsonSchema, Manifest, ManifestState } from "../../../src/features/manifest/index.ts"

const text = { type: "string" }
const object = (fields: Record<string, JsonSchema>, extra: JsonSchema = {}): JsonSchema => ({ type: "object", properties: fields, required: ["title"], ...extra })
const state = (over: Partial<ManifestState> = {}): ManifestState => ({ id: "acme/board/rows", value: object({ title: text }), initial: { title: "" }, for: "person", keep: "always", allow: [], ...over })
const manifest = (...state: ManifestState[]): Manifest => ({ format: 1, id: "acme/board", version: "1.0.0", title: "Board", builtWith: "0.0.0", contributes: [], needs: [], opens: { operations: [], places: [], items: [], events: [] }, requires: [], state, settings: [], environment: [], files: [] })
const step = (name: string) => ({ name, file: `steps/${name}.js` })

test("persistent inventories: empty, unmatched, drop, addition and session", () => {
  assert.deepEqual(dataPlan(manifest(), manifest()), { set: "same", steps: [], drops: [], problems: [] })
  assert.equal(dataPlan(manifest(), manifest(state())).set, "copy")
  assert.deepEqual(dataPlan(manifest(state()), manifest()).drops, ["acme/board/rows"])
  assert.equal(dataPlan(manifest(state()), manifest(state({ id: "acme/board/fresh" }))).set, "copy")
  assert.equal(dataPlan(manifest(state({ keep: "session" })), manifest()).set, "same")
})

test("optional additions, widening, annotation and both compatibility directions", () => {
  for (const additionalProperties of [true, false]) {
    const before = state({ value: object({ title: text }, { additionalProperties }) })
    const next = state({ value: object({ title: text, tag: text }, { additionalProperties }) })
    assert.deepEqual(dataPlan(manifest(before), manifest(next)), { set: "copy", steps: [], drops: [], problems: [] })
  }
  const old = state({ value: { type: "integer" }, initial: 0 })
  assert.deepEqual(dataPlan(manifest(old), manifest({ ...old, value: { type: "number" } })).problems, [])
  assert.equal(dataPlan(manifest(old), manifest({ ...old, value: { type: "number" } })).set, "copy")
  assert.deepEqual(dataPlan(manifest(state()), manifest(state({ value: object({ title: { ...text, description: "Name" } }) }))), { set: "same", steps: [], drops: [], problems: [] })
})

test("owner, key and object identity must stay fixed even when there are steps", () => {
  for (const over of [{ for: "everyone" as const }, { key: text }, { object: { type: "project", id: ["id"] } }]) {
    const result = dataPlan(manifest(state()), manifest(state({ ...over, steps: [step("convert")] })))
    assert.deepEqual(result.problems, [{ state: "acme/board/rows", code: "shape-changed" }])
  }
  const old = state({ for: "object", key: object({ id: text }), object: { type: "project", id: ["id"], revision: "revision" } })
  assert.equal(dataPlan(manifest(old), manifest({ ...old, object: { ...old.object!, revision: "rev" } })).set, "same")
})

test("step history is append only; missing reverse history is not an update", () => {
  const before = state({ steps: [step("first")] })
  const after = state({ steps: [step("first"), step("second")] })
  assert.deepEqual(dataPlan(manifest(before), manifest(after)), { set: "copy", steps: [{ state: after.id, name: "second" }], drops: [], problems: [] })
  assert.deepEqual(dataPlan(manifest(after), manifest(before)).problems, [{ state: before.id, code: "steps-changed" }])
  assert.deepEqual(dataPlan(manifest(before), manifest(state({ steps: [step("other")] }))).problems, [{ state: before.id, code: "steps-changed" }])
  const narrowed = state({ value: object({ title: text, tag: text }, { required: ["title", "tag"] }) })
  assert.deepEqual(dataPlan(manifest(state()), manifest(narrowed)).problems, [{ state: before.id, code: "value-changed" }])
})

test("derive a one to one map before row checks: competing rename and same ID are rejected", () => {
  const rows = state()
  const other = state({ id: "acme/board/other" })
  const result = dataPlan(manifest(rows, other), manifest({ ...rows, renamedFrom: [other.id] }))
  assert.deepEqual(result.problems, [{ state: rows.id, code: "name-taken" }])
  const split = stateMapping(manifest(rows), manifest(rows, { ...other, renamedFrom: [rows.id] }))
  assert.deepEqual(split.problems.map((issue) => issue.state), [other.id, rows.id])
  const renamed = state({ id: "acme/board/renamed", renamedFrom: [rows.id], steps: [step("fix")] })
  assert.deepEqual(dataPlan(manifest(rows, other), manifest(renamed)), { set: "copy", steps: [{ state: renamed.id, name: "fix" }], drops: [other.id], problems: [] })
})

test("a dropped name reintroduced later starts fresh, without discovering old sets", () => {
  const a = manifest(state())
  const b = manifest()
  const c = manifest(state())
  assert.deepEqual(dataPlan(a, b).drops, ["acme/board/rows"])
  assert.equal(dataPlan(b, c).set, "copy")
  assert.deepEqual(stateMapping(b, c).pairs, [])
  assert.equal(stateMapping(b, c).added.length, 1)
})
