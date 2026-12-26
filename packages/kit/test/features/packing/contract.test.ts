import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { generateContract } from "../../../src/features/packing/index.ts"

const text = (files: ReadonlyMap<string, Uint8Array>, path: string): string => new TextDecoder().decode(files.get(path))

const manifest = (title: string): Manifest => ({
  format: 1, id: "acme/projects", version: "1.2.0", title: "Projects", builtWith: "0.2.0",
  contributes: [], needs: [], requires: [], settings: [], environment: [], files: [],
  opens: {
    places: [{ id: "acme/projects/tabs", exportName: "projectTabs", kind: "tab", input: { type: "object", title, required: ["a"], properties: { a: { type: "string" }, title: { type: "string" } } } }],
    items: [{
      id: "acme/projects/mark", exportName: "mark", place: "bob/history/row", kind: "spot", at: ["after"], allow: ["change"],
      input: { type: "object", title, required: ["id"], properties: { id: { type: "string" } } },
    }],
    operations: [{ id: "acme/projects/create-task", exportName: "createTask", input: { type: "object" }, output: { type: "integer" }, allow: ["check"], uses: [] }],
    events: [],
  },
  state: [
    { id: "acme/projects/open-count", exportName: "openCount", value: { type: "integer" }, initial: 0, keep: "always", for: "person", allow: ["read"] },
    { id: "acme/projects/private-note", value: { type: "string" }, initial: "", keep: "always", for: "person", allow: [] },
  ],
})

test("a contract has the package, the code, the types and the fingerprint, and only readable state", () => {
  const files = generateContract(manifest("one"))
  assert.deepEqual([...files.keys()].toSorted(), ["contract.json", "index.d.ts", "index.js", "package.json"])
  assert.match(text(files, "index.js"), /export const projectTabs = /u)
  assert.match(text(files, "index.js"), /export const createTask = /u)
  assert.match(text(files, "index.js"), /defineReadableState/u)
  assert.doesNotMatch(text(files, "index.js"), /private-note/u)
  const description = JSON.parse(text(files, "package.json")) as { name: string; version: string; peerDependencies: Record<string, string> }
  assert.equal(description.name, "@acme/projects-contract")
  assert.equal(description.version, "1.2.0")
  assert.deepEqual(Object.keys(description.peerDependencies).toSorted(), ["@extension-foundation/core", "typebox"])
})

test("texts of schemas change the files but not the fingerprint; data changes both", () => {
  const fingerprint = (value: Manifest): string =>
    (JSON.parse(text(generateContract(value), "contract.json")) as { fingerprint: string }).fingerprint
  assert.equal(fingerprint(manifest("one")), fingerprint(manifest("two")))
  const changed = manifest("one")
  const operations = changed.opens.operations.map((operation) => ({ ...operation, output: { type: "string" } }))
  assert.notEqual(fingerprint(changed), fingerprint({ ...changed, opens: { ...changed.opens, operations } }))
  assert.match(fingerprint(changed), /^sha256:[0-9a-f]{64}$/u)
})

test("the same manifest with keys in another order gives the same bytes", () => {
  const original = manifest("one")
  const reversed = JSON.parse(JSON.stringify(original, (_key, value: unknown) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).toReversed())
      : value)) as Manifest
  const first = generateContract(original)
  const second = generateContract(reversed)
  for (const [path, bytes] of first) {
    assert.deepEqual(second.get(path), bytes, path)
  }
})

test("a place of an unknown kind cannot be generated", () => {
  const places = [{ id: "acme/projects/odd", exportName: "odd", kind: "hologram", input: { type: "object" } }]
  const value = manifest("one")
  assert.throws(() => generateContract({ ...value, opens: { ...value.opens, places } }), /hologram/u)
})

test("a name that is not an export name is never written into code", () => {
  const value = manifest("one")
  const places = value.opens.places.map((place) => ({ ...place, exportName: "x = 1; globalThis.evil()" }))
  assert.throws(() => generateContract({ ...value, opens: { ...value.opens, places } }), /export name/u)
})

test("a const or enum of objects and arrays is typed by its values, sorted", () => {
  const input = { type: "object", properties: { mode: { const: { b: [1, "x"], a: null } }, pick: { enum: [[], {}] } } }
  const value = manifest("one")
  const events = [{ id: "acme/projects/moved", exportName: "moved", data: input }]
  const types = text(generateContract({ ...value, opens: { ...value.opens, events } }), "index.d.ts")
  assert.ok(types.includes(`"mode"?: { "a": null; "b": [1, "x"] }`), types)
  assert.ok(types.includes(`"pick"?: ([]) | ({ [key: string]: never })`), types)
})
