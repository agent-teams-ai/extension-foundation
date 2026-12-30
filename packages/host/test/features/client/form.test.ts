import assert from "node:assert/strict"
import test from "node:test"
import type { Json, JsonSchema } from "@extension-foundation/core"
import type { Question } from "../../../src/features/commands/contracts/host.ts"
import { answersOf, formOf, formValue, inputOf } from "../../../src/client/index.ts"

test("forms expose only representable required inputs and never manufacture an unsupported object", () => {
  const cases: readonly { readonly schema: JsonSchema; readonly known?: { readonly [name: string]: string }; readonly expected: unknown }[] = [
    { schema: { type: "string" }, expected: undefined },
    { schema: { type: "object", properties: {} }, expected: [] },
    { schema: { type: "object", properties: { x: { type: "string" } } }, expected: [] },
    { schema: { type: "object", properties: { x: { type: "object" } }, required: ["x"] }, expected: undefined },
    { schema: { type: "object", properties: { x: { type: "array" }, y: { type: "string" } }, required: ["y"] }, expected: [{ name: "y", title: "y", kind: "text", required: true }] },
    { schema: { type: "object", properties: { x: { type: "string" } }, required: ["x"] }, known: { x: "provided" }, expected: [] },
    { schema: { type: "object", required: ["missing"] }, expected: undefined },
    { schema: { type: "object", properties: { x: { type: "string", format: "email" } }, required: ["x"] }, expected: undefined },
    { schema: { type: "object", properties: { x: { type: "string", enum: ["a", "b"] } }, required: ["x"] }, expected: [{ name: "x", title: "x", kind: "choice", choices: ["a", "b"], required: true }] },
    { schema: { type: "object", properties: { x: { type: "string", title: "Details", maxLength: 201 }, when: { type: "string", format: "date" } }, required: ["x"] }, expected: [
      { name: "x", title: "Details", kind: "long-text", required: true }, { name: "when", title: "when", kind: "date", required: false },
    ] },
  ]
  for (const example of cases) assert.deepEqual(formOf(example.schema, example.known), example.expected)
  const fields = formOf({ type: "object", properties: { count: { type: "integer" }, amount: { type: "number" }, enabled: { type: "boolean" } }, required: ["count", "enabled"] })!
  assert.deepEqual(formValue(fields, { count: "4", amount: "1.5", enabled: false }), { ok: true, value: { count: 4, amount: 1.5, enabled: false } })
  assert.deepEqual(formValue(fields, { count: "2.5", amount: "0x10" }), { ok: false, errors: { count: "format", amount: "format", enabled: "required" } })
  assert.deepEqual(formValue(fields, { count: "", amount: " ", enabled: true }), { ok: false, errors: { count: "required", amount: "format" } })
})

test("one-time answers require the exact complete personal question the Host offered", () => {
  const question: Question = { id: "q", revision: 3, key: { area: "work", plugin: "acme/plugin" }, caller: { plugin: "acme/plugin", version: "1.0.0", contribution: "acme/plugin/tab" }, target: "acme/plugin/save",
    for: "person:ann", effect: "change", importance: "ordinary", canAnswerOnce: true, items: [{ object: { type: "note", id: ["1"] }, input: "shown-input" }], more: false, activity: "a", at: 1 }
  assert.deepEqual(answersOf(question), ["once", "session", "always", "no", "closed"])
  for (const changed of [{ for: "managers" }, { for: "everyone" }, { more: true }, { canAnswerOnce: false }, { items: [] }, { items: [{ object: "every" as const }] }]) {
    assert.deepEqual(answersOf({ ...question, ...changed }), ["session", "always", "no", "closed"])
  }
})

test("input mapping projects available fields and leaves missing values for the form", () => {
  const item = { id: "acme/plugin/action", contribution: "acme/plugin/action", plugin: "acme/plugin", pluginTitle: "A", version: "1.0.0", digest: "sha256:aa", from: { reference: "source" }, fields: {}, uses: [], views: [], input: { id: "note", title: "missing" } }
  assert.deepEqual(inputOf(item, { note: "n", unrelated: "private" }), { id: "n" })
  assert.throws(() => inputOf(item, null), error => error instanceof Error && "code" in error && error.code === "unavailable")
})

test("form values read only selected own data fields without invoking accessors", () => {
  const fields = [{ name: "count", title: "Count", kind: "integer", required: true }] as const
  let reads = 0
  const accessor = { get count() { reads += 1; return "4" } }
  class InheritedValues {
    readonly [name: string]: unknown
    get count() { reads += 1; return "4" }
  }
  const expected = { ok: false, errors: { count: "required" } }
  assert.deepEqual(formValue(fields, accessor), expected)
  assert.deepEqual(formValue(fields, new InheritedValues()), expected)
  assert.deepEqual(formValue(fields, { count: undefined }), expected)
  assert.deepEqual(formValue(fields, { count: {} }), { ok: false, errors: { count: "format" } })
  assert.equal(reads, 0)
  assert.deepEqual(formValue(fields, { count: "4", get unrelated() { reads += 1; return "private" } }), { ok: true, value: { count: 4 } })
  assert.equal(reads, 0)
})

test("input mapping refuses inherited or accessor properties before reading values", () => {
  const item = { id: "acme/plugin/action", contribution: "acme/plugin/action", plugin: "acme/plugin", pluginTitle: "A", version: "1.0.0", digest: "sha256:aa", from: { reference: "source" }, fields: {}, uses: [], views: [], input: { id: "note", title: "missing" } }
  let reads = 0
  class InheritedInput {
    readonly [name: string]: Json
    get note() { reads += 1; return "n" }
  }
  const inputs: readonly Json[] = [new InheritedInput(), { get note() { reads += 1; return "n" } }, { note: "n", get unrelated() { reads += 1; return "private" } }]
  for (const input of inputs) {
    assert.throws(() => inputOf(item, input), error => error instanceof Error && "code" in error && error.code === "unavailable")
  }
  assert.equal(reads, 0)
  assert.deepEqual(inputOf(item, { note: "n", unrelated: "private" }), { id: "n" })
})
