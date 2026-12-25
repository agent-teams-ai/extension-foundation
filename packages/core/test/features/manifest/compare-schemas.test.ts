import assert from "node:assert/strict"
import test from "node:test"
import { compareSchemas } from "../../../src/features/manifest/index.ts"
import type { Change, JsonSchema } from "../../../src/features/manifest/index.ts"

const object = (properties: Record<string, JsonSchema>, required: string[] = [], over: JsonSchema = {}): JsonSchema =>
  ({ type: "object", properties, required, ...over })
const text: JsonSchema = { type: "string" }
const base = { a: text }

const rows: readonly [string, JsonSchema, JsonSchema, Change, Change][] = [
  ["new optional property", object(base), object({ ...base, b: text }), "compatible", "compatible"],
  ["new required property", object(base), object({ ...base, b: text }, ["b"]), "breaking", "compatible"],
  ["property removed", object({ ...base, b: text }), object(base), "breaking", "breaking"],
  ["required becomes optional", object(base, ["a"]), object(base), "compatible", "breaking"],
  ["optional becomes required", object(base), object(base, ["a"]), "breaking", "compatible"],
  ["enum variant added", { enum: ["a"] }, { enum: ["a", "b"] }, "compatible", "breaking"],
  ["enum variant removed", { enum: ["a", "b"] }, { enum: ["a"] }, "breaking", "compatible"],
  ["enum variant replaced", { enum: ["a"] }, { enum: ["b"] }, "breaking", "breaking"],
  ["anyOf variant added", { anyOf: [{ const: "a" }] }, { anyOf: [{ const: "a" }, { const: "b" }] }, "compatible", "breaking"],
  ["anyOf variant removed", { anyOf: [{ const: "a" }, { const: "b" }] }, { anyOf: [{ const: "a" }] }, "breaking", "compatible"],
  ["maximum bigger", { maximum: 1 }, { maximum: 2 }, "compatible", "breaking"],
  ["maximum smaller", { maximum: 2 }, { maximum: 1 }, "breaking", "compatible"],
  ["minLength smaller", { minLength: 2 }, { minLength: 1 }, "compatible", "breaking"],
  ["minLength bigger", { minLength: 1 }, { minLength: 2 }, "breaking", "compatible"],
  ["bound removed", { maxItems: 1 }, {}, "compatible", "breaking"],
  ["bound added", {}, { exclusiveMinimum: 1 }, "breaking", "compatible"],
  ["integer to number", { type: "integer" }, { type: "number" }, "compatible", "breaking"],
  ["number to integer", { type: "number" }, { type: "integer" }, "breaking", "compatible"],
  ["other type change", text, { type: "number" }, "breaking", "breaking"],
  ["const change", { const: 1 }, { const: 2 }, "breaking", "breaking"],
  ["annotations only", { ...text, title: "a" }, { ...text, title: "b", description: "d", default: "x", examples: ["y"] }, "same", "same"],
  ["annotations of a nested property", object({ a: text }), object({ a: { ...text, description: "d" } }), "same", "same"],
  ["a property named title is not an annotation", object({ title: text }), object({}), "breaking", "breaking"],
  ["order of required and enum", { enum: ["a", "b"] }, { enum: ["b", "a"] }, "same", "same"],
  ["additionalProperties closed", object(base), object(base, [], { additionalProperties: false }), "breaking", "compatible"],
  ["additionalProperties opened", object(base, [], { additionalProperties: false }), object(base, [], { additionalProperties: true }), "compatible", "breaking"],
  ["nested property", object({ a: object(base) }), object({ a: object(base, ["a"]) }), "breaking", "compatible"],
  ["items", { type: "array", items: { maximum: 1 } }, { type: "array", items: { maximum: 2 } }, "compatible", "breaking"],
  ["worst of two", object({ a: { maximum: 1 }, b: { maximum: 1 } }), object({ a: { maximum: 2 }, b: { maximum: 0 } }), "breaking", "breaking"],
  ["identical", object(base, ["a"]), object(base, ["a"]), "same", "same"],
  ["unknown keyword", { pattern: "a" }, { pattern: "b" }, "breaking", "breaking"],
  ["multipleOf", { multipleOf: 2 }, { multipleOf: 4 }, "breaking", "breaking"],
]

for (const [name, before, after, input, output] of rows) {
  test(`compareSchemas: ${name}`, () => assert.deepEqual(compareSchemas(before, after), { input, output }))
}
