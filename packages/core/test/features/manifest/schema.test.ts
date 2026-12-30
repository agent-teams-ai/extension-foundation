/// <reference types="node" />
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import type { Static } from "typebox"
import { Value } from "typebox/value"
import { manifestSchema, schemaWords } from "../../../src/features/manifest/index.ts"
import type { Manifest, ManifestContractReference, ManifestContractReferenceSchema } from "../../../src/features/manifest/index.ts"

// The schema describes exactly the declared type.
export const fromSchema = (value: Static<typeof manifestSchema>): Manifest => value
export const ownerReferenceSchema: ManifestContractReferenceSchema = manifestSchema.properties.opens.properties.operations.items.properties.contractReferences.properties.entries.items.anyOf[0]
export const ownerReferenceFromSchema = (value: Static<typeof ownerReferenceSchema>): ManifestContractReference => value

const names = ["projects", "history", "rules"]
const read = (name: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(readFileSync(new URL(`./${name}.manifest.json`, import.meta.url), "utf8"))
  assert.ok(typeof value === "object" && value !== null)
  return { ...value }
}
const accepts = (value: unknown): boolean => Value.Check(manifestSchema, value)

test("the reference manifests pass", () => {
  for (const name of names) assert.ok(accepts(read(name)), name)
})

test("another format and unknown keys inside uses and needs are refused", () => {
  const projects = read("projects")
  assert.equal(accepts({ ...projects, format: 2 }), false)
  assert.equal(accepts({ ...projects, needs: [{ id: "a/b.c", contract: "sha256:0", limit: 1 }] }), false)
  const contribution = { id: "a/b/c", action: "add", target: "a/b/d", fields: {}, uses: [{ id: "a/b.c", limit: 1 }] }
  assert.equal(accepts({ ...projects, contributes: [contribution] }), false)
})

test("an unknown field passes at the top level and on a place", () => {
  const projects = read("projects")
  assert.ok(accepts({ ...projects, later: true }))
  const places = [{ id: "a/b/c", exportName: "c", kind: "tab", input: {}, later: true }]
  assert.ok(accepts({ ...projects, opens: { places, items: [], operations: [], events: [] } }))
})

test("the schema words are a frozen list", () => {
  assert.ok(Object.isFrozen(schemaWords))
  assert.ok(schemaWords.includes("anyOf"))
  assert.equal(schemaWords.includes("$ref"), false)
  assert.equal(schemaWords.includes("pattern"), false)
})

test("the object of an operation is none or a list", () => {
  const projects = read("projects")
  const withObject = (object: unknown) => ({ ...projects, opens: { places: [], items: [], events: [], operations: [{ id: "a/b/c", exportName: "c", input: {}, output: {}, allow: [], uses: [], object }] } })
  assert.ok(accepts(withObject("none")))
  assert.ok(accepts(withObject(["team", "task"])))
  assert.equal(accepts(withObject([])), false)
  assert.equal(accepts(withObject("projectId")), false)
})

test("a key with a line break and a size that is not a count are refused", () => {
  const projects = read("projects")
  const contribution = { id: "a/b/c", action: "add", target: "a/b/d", fields: {}, uses: [], input: { "a\nb": 1 } }
  assert.equal(accepts({ ...projects, contributes: [contribution] }), false)
  for (const size of [-1, 0.5]) assert.equal(accepts({ ...projects, files: [{ path: "a", digest: "b", size, purpose: "logic" }] }), false)
})

test("`at` of a place has at least one way and no repeats", () => {
  const projects = read("projects")
  const withAt = (at: unknown) => ({ ...projects, opens: { places: [{ id: "a/b/c", exportName: "c", kind: "spot", input: {}, at }], items: [], operations: [], events: [] } })
  assert.ok(accepts(withAt(["before", "instead"])))
  assert.equal(accepts(withAt([])), false)
  assert.equal(accepts(withAt(["after", "after"])), false)
  assert.equal(accepts(withAt(["beside"])), false)
})
