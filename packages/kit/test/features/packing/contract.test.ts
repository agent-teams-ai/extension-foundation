import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { canonicalJson, manifestText, readManifest, withoutTexts } from "@extension-foundation/core"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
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

test("collection SDK retains its distinct author descriptor and refuses unrepresentable dependencies", () => {
  const value = manifest("one")
  const original = value.opens.operations[0]!
  const collection = { ...original, allow: ["collect" as const], readOnly: true as const }
  const input = { ...value, opens: { ...value.opens, operations: [collection] } }
  const files = generateContract(input)
  assert.match(text(files, "index.js"), /defineCollect/u)
  assert.match(text(files, "index.d.ts"), /\$core\.Collection</u)
  const invalid = { ...collection, uses: [{ id: "app/files.read" }] }
  assert.throws(() => generateContract({ ...input, opens: { ...input.opens, operations: [invalid] } }), /cannot carry operation dependencies/u)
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
  await symlink(await realpath(fileURLToPath(new URL("../../../node_modules/@extension-foundation/core", import.meta.url))), join(root, "node_modules/@extension-foundation/core"), "dir")
  await symlink(await realpath(fileURLToPath(new URL("../../../node_modules/typebox", import.meta.url))), join(root, "node_modules/typebox"), "dir")
  await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }))
  await writeFile(join(root, "index.js"), code)
  const environment = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))
  const observed = await createProcessExecutor(createNodeProcessAdapter()).run({ command: process.execPath, cwd: root, environment,
    args: ["--input-type=module", "-e", 'import * as sdk from "./index.js"; console.log(JSON.stringify({ uses: sdk.outer.uses, same: sdk.outer.of[0] === sdk.inner }))'],
    timeoutMs: 180_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 })
  assert.equal(observed.exitCode, 0, observed.stderr)
  assert.deepEqual(JSON.parse(observed.stdout), { uses: [{ id: inner.id }], same: true })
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

test("only approved settings types reach the generated SDK and source input", async () => {
  const value = manifest("settings")
  const operation = { ...value.opens.operations[0]!, uses: [{ id: "host/settings" }],
    contractReferences: { format: 1 as const, entries: [{ id: "host/settings" as const, kind: "settings" as const, local: true as const }] } }
  const settings = [
    { kind: "secret" as const, name: "key", title: "private-secret-title", sendTo: [{ setting: "url" }], for: "person" as const },
    { kind: "value" as const, name: "url", title: "private-title", schema: { type: "string" }, default: "private-default-value", for: "person" as const },
  ]
  const publicSettings = { format: 1 as const, fields: [{ kind: "secret" as const, name: "key" },
    { kind: "value" as const, name: "url", schema: { type: "string" } }] }
  const input = { ...value, settings, publicSettings, opens: { ...value.opens, operations: [operation] } }
  const files = generateContract(input)
  const js = text(files, "index.js"), types = text(files, "index.d.ts")
  assert.match(js, /defineSettingsContract\(\{"key":"secret","url":"value"\}\)/u)
  assert.match(js, /uses: \[\$settings\]/u)
  assert.match(types, /"key": \$core.Secret/u)
  assert.match(types, /"url": \$core.SettingValue<string>/u)
  const { contractInput } = await import("../../../src/features/packing/index.ts")
  const published = [js, types, new TextDecoder().decode(contractInput(input))].join("\n")
  assert.doesNotMatch(published, /private-secret-title|private-title|private-default-value|sendTo/u)
  const changedDefault = { ...input, settings: [settings[0]!, { ...settings[1]!, default: "another-private-value" }] }
  for (const [path, bytes] of files) assert.deepEqual(generateContract(changedDefault).get(path), bytes)
  const changedType = { ...input, settings: [settings[0]!, { ...settings[1]!, schema: { type: "number" }, default: 1 }],
    publicSettings: { ...publicSettings, fields: [publicSettings.fields[0]!, { kind: "value" as const, name: "url", schema: { type: "number" } }] } }
  assert.notEqual(text(generateContract(changedType), "contract.json"), text(files, "contract.json"))
  const unsafe = { ...input, publicSettings: { ...publicSettings, fields: [publicSettings.fields[0]!,
    { kind: "value" as const, name: "url", schema: { type: "string", enum: ["private-enum-value"] } }] } }
  assert.throws(() => generateContract(unsafe), /safe exact structural type/u)
  assert.equal(readManifest(new TextEncoder().encode(manifestText(unsafe))).ok, false)
  const hiddenUse = { id: "host/http.request", only: { to: [{ setting: "privateField" }] } }
  const leaksName = { ...input, opens: { ...input.opens, operations: [{ ...operation, uses: [...operation.uses, hiddenUse] }] } }
  assert.throws(() => generateContract(leaksName), (error: unknown) => error instanceof Error &&
    error.message.includes("unapproved setting") && !error.message.includes("privateField"))
})
