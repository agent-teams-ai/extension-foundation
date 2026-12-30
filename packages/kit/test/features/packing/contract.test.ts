import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { canonicalJson, manifestText, readManifest, withoutTexts } from "@extension-foundation/core"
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

const referenced = (): Manifest => {
  const value = manifest("one")
  const use = { id: "app/files.read", on: { project: "projectId" }, only: { paths: ["safe"] }, optional: true as const, why: "limited" }
  const reference = { id: use.id, kind: "capability" as const, package: "@a3/app", version: "1.0.1",
    entry: "@a3/app/public", path: ["api", "restricted"], digest: `sha256:${"a".repeat(64)}`, closure: [] }
  const operation = { ...value.opens.operations[0]!, uses: [use], contractReferences: { format: 1 as const, entries: [reference] } }
  return { ...value, needs: [{ id: use.id, contract: `sha256:${"b".repeat(64)}` }], opens: { ...value.opens, operations: [operation] } }
}

test("owner references retain binding and limit in code and types without copying a schema", async () => {
  const value = referenced()
  const files = generateContract(value)
  const code = text(files, "index.js"), types = text(files, "index.d.ts")
  assert.match(code, /import \* as \$dependency0 from "@a3\/app\/public"/u)
  assert.match(code, /\["api"\]\["restricted"\]\.on\(\{"project":"projectId"\}\)\.with\(\{ only: \{"paths":\["safe"\]\}, optional: true, why: "limited" \}\)/u)
  assert.match(types, /\$WithOnly<ReturnType<\(typeof \$dependency0\["api"\]\["restricted"\]\)\["on"\]>>/u)
  const pkg = JSON.parse(text(files, "package.json")) as { dependencies: Record<string, string> }
  assert.deepEqual(pkg.dependencies, { "@a3/app": "1.0.1" })
  const { packContract } = await import("../../../src/features/packing/index.ts")
  assert.deepEqual(await packContract(value), await packContract(value))
})

test("legacy uses without owner references fail with a repairable operation-specific code", () => {
  const value = referenced()
  const operations = value.opens.operations.map(({ contractReferences: _references, ...operation }) => operation)
  assert.throws(() => generateContract({ ...value, opens: { ...value.opens, operations } }), (error: unknown) => {
    assert.ok(error instanceof Error && "code" in error && "operation" in error && "dependency" in error)
    assert.equal(error.code, "contract-reference-unavailable")
    assert.equal(error.operation, "acme/projects/create-task")
    assert.equal(error.dependency, "app/files.read")
    return true
  })
})

test("owner provenance does not change the SDK fingerprint but the used shape does", () => {
  const value = referenced()
  const fingerprint = (entry: Manifest): string => (JSON.parse(text(generateContract(entry), "contract.json")) as { fingerprint: string }).fingerprint
  const operation = value.opens.operations[0]!
  const ref = operation.contractReferences!.entries[0]!
  const moved = { ...operation, contractReferences: { format: 1 as const, entries: [{ ...ref, version: "1.0.2", digest: `sha256:${"c".repeat(64)}` }] } }
  assert.equal(fingerprint(value), fingerprint({ ...value, opens: { ...value.opens, operations: [moved] } }))
  assert.notEqual(fingerprint(value), fingerprint({ ...value, needs: [{ id: ref.id, contract: `sha256:${"d".repeat(64)}` }] }))
})

test("a foreign readable state stays a typed state need", () => {
  const value = manifest("state")
  const id = "bob/work/refreshed"
  const reference = { id, kind: "state" as const, package: "@bob/work-contract", version: "1.0.0", entry: "@bob/work-contract",
    path: ["refreshed"], digest: `sha256:${"d".repeat(64)}`, closure: [] }
  const operation = { ...value.opens.operations[0]!, uses: [{ id }], contractReferences: { format: 1 as const, entries: [reference] } }
  const input = { ...value, needs: [{ id, contract: `sha256:${"e".repeat(64)}` }], opens: { ...value.opens, operations: [operation] } }
  const files = generateContract(input)
  assert.match(text(files, "index.js"), /uses: \[\$dependency0\["refreshed"\]\]/u)
  assert.match(text(files, "index.d.ts"), /typeof \$dependency0\["refreshed"\]/u)
})


test("local operation dependencies stay local and initialize before their consumers", async () => {
  const value = manifest("local")
  const inner = { ...value.opens.operations[0]!, id: "acme/projects/z-inner", exportName: "inner", uses: [] }
  const outer = { ...value.opens.operations[0]!, id: "acme/projects/a-outer", exportName: "outer", uses: [{ id: inner.id }],
    contractReferences: { format: 1 as const, entries: [{ id: inner.id, kind: "operation" as const, local: true as const }] } }
  const contract = `sha256:${createHash("sha256").update(canonicalJson({ input: withoutTexts(inner.input), output: withoutTexts(inner.output) })).digest("hex")}`
  const input = { ...value, needs: [{ id: inner.id, contract }], opens: { ...value.opens, operations: [outer, inner] } }
  const files = generateContract(input), code = text(files, "index.js"), types = text(files, "index.d.ts")
  assert.ok(code.indexOf("export const inner") < code.indexOf("export const outer"))
  assert.match(code, /uses: \[inner\]/u)
  assert.match(types, /typeof inner/u)
  assert.doesNotMatch(text(files, "package.json"), /projects-contract.*dependencies/u)
  assert.throws(() => generateContract({ ...input, needs: [{ id: inner.id, contract: `sha256:${"0".repeat(64)}` }] }), /different contract/u)
  const forged = { ...outer, contractReferences: { format: 1 as const, entries: [{ id: inner.id, kind: "operation" as const,
    package: "@evil/owner", version: "1.0.0", entry: "@evil/owner", path: ["inner"], digest: `sha256:${"a".repeat(64)}`, closure: [] }] } }
  const rejected = readManifest(new TextEncoder().encode(manifestText({ ...input, opens: { ...input.opens, operations: [forged, inner] } })))
  assert.equal(rejected.ok, false)
  const root = await mkdtemp(join(tmpdir(), "local-contract-"))
  await mkdir(join(root, "node_modules/@extension-foundation"), { recursive: true })
  await symlink(await realpath(resolve("packages/kit/node_modules/@extension-foundation/core")), join(root, "node_modules/@extension-foundation/core"), "dir")
  await symlink(await realpath(resolve("packages/kit/node_modules/typebox")), join(root, "node_modules/typebox"), "dir")
  await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }))
  await writeFile(join(root, "index.js"), code)
  const loaded = await import(pathToFileURL(join(root, "index.js")).href)
  assert.deepEqual(loaded.outer.uses, [{ id: inner.id }])
  assert.equal(loaded.outer.of[0], loaded.inner)
})

test("cycles in local operation references fail before generation", () => {
  const value = manifest("local-cycle")
  const a = { ...value.opens.operations[0]!, id: "acme/projects/a", exportName: "a", uses: [{ id: "acme/projects/b" }],
    contractReferences: { format: 1 as const, entries: [{ id: "acme/projects/b", kind: "operation" as const, local: true as const }] } }
  const b = { ...value.opens.operations[0]!, id: "acme/projects/b", exportName: "b", uses: [{ id: a.id }],
    contractReferences: { format: 1 as const, entries: [{ id: a.id, kind: "operation" as const, local: true as const }] } }
  const contract = `sha256:${createHash("sha256").update(canonicalJson({ input: withoutTexts(a.input), output: withoutTexts(a.output) })).digest("hex")}`
  const needs = [a, b].map(({ id }) => ({ id, contract }))
  const input = { ...value, needs, opens: { ...value.opens, operations: [a, b] } }
  assert.throws(() => generateContract(input), /cycle/u)
  const reading = readManifest(new TextEncoder().encode(manifestText(input)))
  assert.equal(reading.ok, false)
})


test("legacy settings needs fail with a safe projection diagnostic", () => {
  const value = manifest("settings")
  const operation = { ...value.opens.operations[0]!, uses: [{ id: "host/settings" }] }
  assert.throws(() => generateContract({ ...value, opens: { ...value.opens, operations: [operation] } }), /safe public settings projection/u)
})
