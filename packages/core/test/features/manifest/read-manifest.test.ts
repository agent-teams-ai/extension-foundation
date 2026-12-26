/// <reference types="node" />
import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"
import test from "node:test"
import { compareSchemas, isPluginId, isSegment, readManifest } from "../../../src/features/manifest/index.ts"
import type { JsonSchema } from "../../../src/features/manifest/index.ts"

const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value))
const many = <T>(count: number, item: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => item(index))
const digest = `sha256:${"0".repeat(64)}`

const manifest = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 1, id: "a/p", version: "1.0.0", title: "P", builtWith: "0.2.0", contributes: [], needs: [],
  opens: { places: [], items: [], operations: [], events: [] }, requires: [], state: [], settings: [],
  environment: [], files: [], ...over,
})
const opens = (over: Record<string, unknown>) => ({ places: [], items: [], operations: [], events: [], ...over })
const contribution = (name: string, over: Record<string, unknown> = {}) =>
  ({ id: `a/p/${name}`, action: "add", target: "app/x/y", fields: {}, uses: [], ...over })
const exportName = (id: string) => id.replaceAll(/[^A-Za-z0-9]/g, "_")
const operation = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, exportName: exportName(id), input: {}, output: {}, allow: [], uses: [], ...over })
const place = (id: string, input: unknown = {}) => ({ id, exportName: exportName(id), kind: "tab", input })
const event = (id: string) => ({ id, exportName: exportName(id), data: {} })
const item = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, exportName: exportName(id), place: "a/p/tabs", kind: "tab", input: {}, allow: [], ...over })
const state = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, value: {}, initial: 0, keep: "always", for: "person", allow: [], ...over })
const file = (path: string) => ({ path, digest, size: 1, purpose: "asset" })
const setting = (name: string) => ({ kind: "secret", name, title: "T", sendTo: [], for: "person" })

const codes = (document: Record<string, unknown> | Uint8Array): string[] => {
  const result = readManifest(document instanceof Uint8Array ? document : encode(document))
  if (result.ok) return []
  for (const problem of result.problems) assert.ok(problem.fix.length > 0, problem.code)
  return [...new Set(result.problems.map((problem) => problem.code))]
}
const passes = (document: Record<string, unknown> | Uint8Array): void => assert.deepEqual(codes(document), [])
const refuses = (document: Record<string, unknown> | Uint8Array, code: string): void =>
  assert.deepEqual(codes(document), [code])

test("a minimal manifest is read", () => {
  const result = readManifest(encode(manifest()))
  assert.ok(result.ok)
  assert.equal(result.manifest.id, "a/p")
  assert.deepEqual(result.ignored, [])
})

const sized = (bytes: number): Uint8Array => {
  const empty = encode(manifest({ pad: "" })).length
  return encode(manifest({ pad: "x".repeat(bytes - empty) }))
}
const nested = (levels: number): unknown => (levels === 0 ? 1 : [nested(levels - 1)])
const inPlace = (schema: unknown) => manifest({ opens: opens({ places: [place("a/p/tabs", schema)] }) })
const schemaOfBytes = (bytes: number) => ({ description: "x".repeat(bytes - JSON.stringify({ description: "" }).length) })
const schemaOfDepth = (depth: number): Record<string, unknown> => (depth === 1 ? {} : { items: schemaOfDepth(depth - 1) })
const schemaOfNodes = (nodes: number) => ({ properties: Object.fromEntries(many(nodes - 1, (i) => [`p${i}`, {}])) })
const longId = (length: number) => `a/p/${"n".repeat(length - 4)}`

const limits: readonly [string, number, (value: number) => Record<string, unknown> | Uint8Array, string][] = [
  ["manifest bytes", 256 * 1024, sized, "too-large"],
  ["document nesting", 32, (n) => manifest({ pad: nested(n - 1) }), "too-deep"],
  ["schema bytes", 32 * 1024, (n) => inPlace(schemaOfBytes(n)), "limit-exceeded"],
  ["schema nesting", 16, (n) => inPlace(schemaOfDepth(n)), "limit-exceeded"],
  ["schema nodes", 2000, (n) => inPlace(schemaOfNodes(n)), "limit-exceeded"],
  ["contributes", 500, (n) => manifest({ contributes: many(n, (i) => contribution(`c${i}`)) }), "limit-exceeded"],
  ["opens", 500, (n) => manifest({ opens: opens({
    places: many(n - 1, (i) => place(`a/p/p${i}`)), events: [event("a/p/e")],
  }) }), "limit-exceeded"],
  ["needs", 200, (n) => manifest({ needs: many(n, (i) => ({ id: `app/x.n${i}`, contract: digest })) }), "limit-exceeded"],
  ["state", 200, (n) => manifest({ state: many(n, (i) => state(`a/p/s${i}`)) }), "limit-exceeded"],
  ["settings", 50, (n) => manifest({ settings: many(n, (i) => setting(`s${i}`)) }), "limit-exceeded"],
  ["files", 2000, (n) => manifest({ files: many(n, (i) => file(`f/${i}`)) }), "limit-exceeded"],
  ["renamedFrom", 8, (n) => manifest({ opens: opens({ places: [
    { ...place("a/p/tabs"), renamedFrom: many(n, (i) => `a/p/old${i}`) },
  ] }) }), "limit-exceeded"],
  ["ID length", 200, (n) => manifest({ contributes: [contribution("c", { id: longId(n) })] }), "limit-exceeded"],
  ["title length", 200, (n) => manifest({ title: "t".repeat(n) }), "limit-exceeded"],
  ["why length", 500, (n) => manifest({ contributes: [
    contribution("c", { uses: [{ id: "app/x.y", why: "w".repeat(n) }] }),
  ] }), "limit-exceeded"],
]

for (const [name, limit, build, code] of limits) {
  test(`limit of ${name}`, () => {
    passes(build(limit))
    refuses(build(limit + 1), code)
  })
}

const refusals: readonly [string, Record<string, unknown> | Uint8Array, string][] = [
  ["encoding", new Uint8Array([0x7b, 0xff, 0x7d]), "bad-encoding"],
  ["JSON", new TextEncoder().encode("{"), "bad-json"],
  ["depth before schemas", manifest({ opens: opens({ places: [place("a/p/tabs", { pad: nested(40) })] }) }), "too-deep"],
  ["format", manifest({ format: 2 }), "unsupported-format"],
  ["critical", manifest({ critical: ["sandbox"] }), "critical-field"],
  ["shape", manifest({ title: 1 }), "bad-shape"],
  ["not an object", new TextEncoder().encode("[]"), "bad-shape"],
  ["schema keyword", inPlace({ type: "string", pattern: "a" }), "schema-not-allowed"],
  ["nested schema keyword", inPlace({ properties: { a: { $ref: "x" } } }), "schema-not-allowed"],
  ["schema that is no object", inPlace(5), "schema-not-allowed"],
  ["own ID outside the namespace", manifest({ contributes: [contribution("c", { id: "b/q/c" })] }), "foreign-name"],
  ["renamedFrom of another plugin", manifest({ state: [state("a/p/s", { renamedFrom: ["b/q/s"] })] }), "foreign-name"],
  ["duplicate contribution", manifest({ contributes: [contribution("c"), contribution("c")] }), "duplicate-id"],
  ["duplicate state", manifest({ state: [state("a/p/s"), state("a/p/s")] }), "duplicate-id"],
  ["contribution named as an operation", manifest({
    contributes: [contribution("c")], opens: opens({ operations: [operation("a/p/c")] }),
  }), "duplicate-id"],
  ["unknown file", manifest({ contributes: [contribution("c", { file: "logic/c.js" })] }), "unknown-file"],
  ["unknown view file", manifest({ contributes: [
    contribution("c", { views: [{ web: "v.js", styles: "shared", html: false }] }),
  ] }), "unknown-file"],
  ["reserved name", new TextEncoder().encode(JSON.stringify(manifest()).replace('"format":1', '"format":1,"__proto__":{}')), "reserved-name"],
  ["reserved schema property", inPlace({ properties: { constructor: {} } }), "reserved-name"],
]

for (const [name, document, code] of refusals) {
  test(`refuses a manifest: ${name}`, () => refuses(document, code))
}

test("a contribution may share the ID of the item it adds", () => {
  const items = [item("a/p/main")]
  const own = opens({ items, places: [place("a/p/tabs")] })
  passes(manifest({ opens: own, contributes: [contribution("main", { target: "a/p/tabs" })] }))
  refuses(manifest({ opens: own, contributes: [contribution("main", { action: "change", target: "a/p/tabs" })] }), "duplicate-id")
})

test("every problem of the failing group is reported", () => {
  const result = readManifest(encode(manifest({ contributes: [
    contribution("x", { id: "b/q/x" }), contribution("y", { id: "b/q/y" }),
  ] })))
  assert.ok(!result.ok)
  assert.deepEqual(result.problems.map((problem) => problem.at), ["/contributes/0/id", "/contributes/1/id"])
})

test("an unknown field is ignored and reported, inside uses it refuses", () => {
  const result = readManifest(encode(manifest({
    extra: 1, contributes: [contribution("c", { "a/b~c": 1 })],
  })))
  assert.ok(result.ok)
  assert.deepEqual(result.ignored, ["/contributes/0/a~1b~0c", "/extra"])
  refuses(manifest({ contributes: [contribution("c", { uses: [{ id: "app/x.y", limit: 1 }] })] }), "bad-shape")
})

const formed: readonly [string, string][] = [
  ["host/x", "reserved-name"], ["acme", "bad-shape"], ["acme/a/b", "bad-shape"], ["Acme/x", "bad-shape"],
  ["acme/x_y", "bad-shape"], ["acme/-x", "bad-shape"],
]
for (const [id, code] of formed) {
  test(`refuses the plugin ID ${id}`, () => {
    assert.equal(isPluginId(id), false)
    refuses(manifest({ id }), code)
  })
}

const own: readonly [string, string][] = [
  ["acme/x/a/b", "bad-shape"], ["acme/x/", "bad-shape"], ["acme/xy/a", "foreign-name"],
]
for (const [id, code] of own) {
  test(`refuses the own ID ${id}`, () => {
    refuses(manifest({ id: "acme/x", contributes: [contribution("c", { id })] }), code)
    refuses(manifest({ id: "acme/x", state: [state("acme/x/s", { renamedFrom: [id] })] }), code)
  })
}

test("a plugin ID has two segments", () => {
  assert.ok(isPluginId("acme/x-2"))
  assert.ok(isSegment("x-2"))
  assert.equal(isSegment("x-"), false)
})

test("an unknown key in a setting or in the object of a state is refused", () => {
  refuses(manifest({ settings: [{ ...setting("s"), limit: 1 }] }), "bad-shape")
  refuses(manifest({ state: [state("a/p/s", { object: { id: ["a"], limit: 1 } })] }), "bad-shape")
})

const way = (over: Record<string, unknown>) => ({ ...place("a/p/tabs"), ...over })
const spots: readonly [string, Record<string, unknown>][] = [
  ["a spot without at", opens({ places: [way({ kind: "spot" })] })],
  ["at on a tab", opens({ places: [way({ at: ["before"] })] })],
  ["an item of a spot without at", opens({ items: [item("a/p/main", { kind: "spot" })] })],
  ["at on an item of a tab", opens({ items: [item("a/p/main", { at: ["after"] })] })],
  ["a repeated at", opens({ places: [way({ kind: "spot", at: ["before", "before"] })] })],
]
for (const [name, own] of spots) {
  test(`refuses a manifest: ${name}`, () => refuses(manifest({ opens: own }), "bad-shape"))
}

test("a spot lists its ways", () => {
  passes(manifest({ opens: opens({
    places: [way({ kind: "spot", at: ["before", "instead"] })], items: [item("a/p/main", { kind: "spot", at: ["before"] })],
  }) }))
})

const named = (name: string) => manifest({ opens: opens({ places: [{ ...place("a/p/tabs"), exportName: name }] }) })
for (const name of ["x = 1; evil()", "default", "$x", "n".repeat(101)]) {
  test(`refuses the export name ${name.slice(0, 20)}`, () => refuses(named(name), "bad-export-name"))
}

test("a repeated export name is refused across the lists and state", () => {
  refuses(manifest({
    opens: opens({ places: [{ ...place("a/p/tabs"), exportName: "same" }] }),
    state: [state("a/p/s", { allow: ["read"], exportName: "same" })],
  }), "duplicate-export")
})

test("a state has an export name exactly when others may read it", () => {
  passes(manifest({ state: [state("a/p/s", { allow: ["read"], exportName: "s" })] }))
  refuses(manifest({ state: [state("a/p/s", { allow: ["read"] })] }), "bad-shape")
  refuses(manifest({ state: [state("a/p/s", { exportName: "s" })] }), "bad-shape")
})

test("the schema of an item is checked", () => {
  refuses(manifest({ opens: opens({ items: [item("a/p/main", { input: { pattern: "a" } })] }) }), "schema-not-allowed")
})

const hostile = (document: string | Record<string, unknown>): string[] =>
  codes(new TextEncoder().encode(typeof document === "string" ? document : JSON.stringify(document)))
const critical = (items: string) => `{"format":1,"critical":[${items}]}`

test("a critical entry that is not a name is refused without a throw", () => {
  for (const entry of ['{"toString":1}', '[{"toString":1,"valueOf":1}]', "{}", "1"]) {
    assert.deepEqual(hostile(critical(entry)), ["bad-shape"], entry)
  }
})

test("very many problems are refused and capped", () => {
  const result = readManifest(new TextEncoder().encode(critical(Array(125_000).fill(1).join(","))))
  assert.ok(!result.ok)
  assert.equal(result.problems.length, 100)
  assert.deepEqual(hostile(manifest({ environment: Array(100_000).fill(1) })), ["bad-shape"])
})

test("text that is no Unicode and numbers that are not finite are refused", () => {
  assert.deepEqual(hostile(manifest({ title: "\ud800" })), ["bad-shape"])
  assert.deepEqual(hostile(inPlace({ const: "\ud800" })), ["bad-shape"])
  assert.deepEqual(hostile(inPlace({ properties: { "\ud800": {} } })), ["bad-shape"])
  assert.deepEqual(hostile(JSON.stringify(inPlace({ maximum: 12_345 })).replace("12345", "1e999")), ["bad-shape"])
})

const wrong: readonly unknown[] = [
  { type: "strnig" }, { type: 5 }, { type: ["string"] }, { required: "x" }, { required: [{ toString: 1 }] },
  { minimum: "x" }, { multipleOf: 0 }, { minLength: -1 }, { maxItems: 1.5 }, { enum: "a" }, { anyOf: [] },
  { title: 1 }, { description: { a: 1 } }, { examples: "a" }, { items: [{}] }, { additionalProperties: 1 },
]
const right: readonly JsonSchema[] = [
  {}, { type: "object", properties: { a: { type: "integer" } }, required: ["a"], additionalProperties: false },
  { type: "null" }, { enum: ["a", 1, null] }, { const: { b: [1] } }, { anyOf: [{ const: "a" }] }, { allOf: [{}] },
  { minimum: -1, maximum: 1.5, exclusiveMinimum: 0, exclusiveMaximum: 2, multipleOf: 0.5 },
  { type: "array", items: {}, minItems: 0, maxItems: 2 }, { type: "string", minLength: 0, maxLength: 1 },
  { title: "t", description: "d", default: [1], examples: [1] },
]

test("a keyword with a value of the wrong kind is refused", () => {
  for (const schema of wrong) {
    assert.deepEqual(hostile(inPlace(schema)), ["schema-not-allowed"], JSON.stringify(schema))
  }
})

test("compareSchemas never throws on schemas readManifest accepts", () => {
  for (const before of right) {
    passes(inPlace(before))
    for (const after of right) {
      assert.doesNotThrow(() => compareSchemas(before, after), JSON.stringify([before, after]))
    }
  }
})

test("a spot lists at most its four ways", () => {
  const spot = { ...place("a/p/tabs"), kind: "spot", at: ["before", "after", "around", "instead", "before"] }
  assert.deepEqual(hostile(manifest({ opens: opens({ places: [spot] }) })), ["bad-shape"])
})

test("a version or builtWith that is not an exact version is refused", async () => {
  const bytes = await readFile(new URL("projects.manifest.json", import.meta.url), "utf8")
  for (const field of ["version", "builtWith"]) {
    for (const value of ["../../x", "1.0", "^1.0.0", "1.0.0/..", ""]) {
      const text = JSON.stringify({ ...JSON.parse(bytes) as object, [field]: value })
      const reading = readManifest(new TextEncoder().encode(text))
      assert.ok(!reading.ok, `${field} ${value}`)
      assert.deepEqual(reading.problems.map(({ code, at }) => [code, at]), [["bad-shape", `/${field}`]])
    }
  }
})
