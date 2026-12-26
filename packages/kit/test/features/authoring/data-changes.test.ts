import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import type { JsonSchema, Manifest, ManifestState } from "@extension-foundation/core"
import { againstArchive, dataChanges } from "../../../src/features/authoring/index.ts"
import { packArchive } from "../../../src/features/packing/index.ts"
import { temporary } from "./support.ts"

const id = "acme/sample/board"
const value: JsonSchema = { type: "object", properties: { title: { type: "string" } }, required: ["title"], additionalProperties: false }
const state = (over: Partial<ManifestState> = {}): ManifestState => ({ id, value, initial: { title: "" }, keep: "always", for: "person", allow: [], ...over })
const manifest = (...states: ManifestState[]): Manifest => ({ format: 1, id: "acme/sample", version: "1.0.0", title: "Sample", builtWith: "0.0.0", contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] }, requires: [], state: states, settings: [], environment: [], files: [] })
const changed = (schema: JsonSchema): ManifestState => state({ value: schema })
const codes = (before: ManifestState, after: ManifestState) => {
  const result = dataChanges(manifest(before), manifest(after))
  return [result.problems.map(({ code }) => code), result.warnings.map(({ code }) => code)]
}
const step = (name: string) => ({ name, file: `steps/${name}.js` })

test("guide decisions: optional addition, required addition, rename, split, join, type, enum, removal and meaning", () => {
  const fields = { title: { type: "string" }, tag: { type: "string" } }
  assert.deepEqual(codes(state(), changed({ ...value, properties: fields })), [[], []])
  const breaking: JsonSchema[] = [
    { ...value, properties: fields, required: ["title", "tag"] },
    { ...value, properties: { name: { type: "string" } }, required: ["name"] },
    { ...value, properties: { first: { type: "string" }, last: { type: "string" } }, required: ["first", "last"] },
    { ...value, properties: { title: { type: "number" } } },
    { ...value, properties: {}, required: [] },
  ]
  for (const schema of breaking) assert.deepEqual(codes(state(), changed(schema))[0], ["state-needs-step"])
  const joined = state({ value: breaking[2]! })
  assert.deepEqual(codes(joined, state())[0], ["state-needs-step"])
  assert.deepEqual(codes(state({ value: { enum: ["a"] }, initial: "a" }), state({ value: { enum: ["a", "b"] }, initial: "a" })), [[], ["rollback-may-fail"]])
  assert.deepEqual(codes(state({ value: { type: "integer" }, initial: 0 }), state({ value: { type: "number" }, initial: 0 })), [[], ["rollback-may-fail"]])
  // Meaning cannot be inferred from an unchanged schema. An author still appends the declared step.
  assert.deepEqual(codes(state(), state()), [[], []])
  for (const schema of breaking) assert.deepEqual(codes(state(), changedWithStep(schema)), [[], []])
})

const changedWithStep = (schema: JsonSchema): ManifestState => state({ value: schema, steps: [step("convert-value")] })

test("owner, key and object changes are refused even with an author step", () => {
  for (const over of [{ for: "everyone" as const }, { key: { type: "string" } }, { object: { type: "project", id: ["projectId"] } }]) {
    assert.deepEqual(codes(state(), state({ ...over, steps: [step("convert-value")] })), [["state-key-changed"], []])
  }
})

test("released history and ambiguous mapping give state-specific corrections", () => {
  const old = state({ steps: [step("first"), step("second")] })
  const next = state({ steps: [step("second"), step("first")] })
  const result = dataChanges(manifest(old), manifest(next))
  assert.deepEqual(result.problems.map(({ code, at }) => [code, at]), [["released-step-changed", `/state/${id}`]])
  assert.match(result.problems[0]!.fix, /original order/u)
  const other = state({ id: "acme/sample/other" })
  const ambiguous = dataChanges(manifest(state(), other), manifest(state({ renamedFrom: [other.id] })))
  assert.deepEqual(ambiguous.problems.map(({ code }) => code), ["name-taken"])
})

test("renames use matched source step digests; missing matches still report every dropped state", () => {
  const old = state({ steps: [step("first")] })
  const next = state({ id: "acme/sample/renamed", renamedFrom: [id], steps: [{ name: "first", file: "steps/renamed.js" }] })
  const before = { ...manifest(old), files: [{ path: "steps/first.js", digest: "sha256:old", size: 1, purpose: "logic" as const }] }
  const after = { ...manifest(next), files: [{ path: "steps/renamed.js", digest: "sha256:new", size: 1, purpose: "logic" as const }] }
  assert.deepEqual(dataChanges(before, after).warnings.map(({ code, at }) => [code, at]), [["released-step-edited", "/state/acme/sample/renamed"]])
  assert.deepEqual(dataChanges(before, { ...after, files: [{ ...after.files[0]!, digest: "sha256:old" }] }).warnings, [])
  assert.deepEqual(dataChanges(manifest(old, state({ id: "acme/sample/empty" })), manifest()).warnings.map(({ code, at }) => [code, at]), [
    ["state-dropped", "/state/acme/sample/board"], ["state-dropped", "/state/acme/sample/empty"],
  ])
  // B removed the name. C starts fresh, with no claim about records retained from A.
  assert.deepEqual(dataChanges(manifest(), manifest(old)), { problems: [], warnings: [] })
})

test("prior input is structurally checked inert content, including a different plugin and damaged bytes", async () => {
  const folder = await temporary()
  const file = join(folder, "old.tgz")
  const old = manifest(state())
  await writeFile(file, await packArchive({ manifest: old, files: new Map() }))
  assert.deepEqual(await againstArchive(file, old), { problems: [], warnings: [] })
  const other = await againstArchive(file, { ...old, id: "other/plugin" })
  assert.deepEqual(other.problems.map(({ code }) => code), ["other-plugin"])
  await writeFile(file, "damaged")
  const damaged = await againstArchive(file, old)
  assert.deepEqual(damaged.problems.map(({ code }) => code), ["bad-archive"])
  assert.deepEqual(damaged.warnings, [])
})
