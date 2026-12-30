/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { manifestSchema } from "../../../src/features/manifest/index.ts"
import {
  defineCapability, defineItem, defineNeeds, defineObject, defineOperation, definePlugin, definePoint, defineReadableState, defineSettings, defineState, secret, setting, spot, tab,
} from "../../../src/features/contract/index.ts"
import { inputFor, manifestOf, problemsOf } from "./support.ts"

const settings = defineSettings({
  token: secret({ title: "Token", sendTo: ["https://api.example.com"] }),
  repository: setting(Type.String(), { title: "Repository", default: "" }),
})
const view = () => Promise.resolve({ default: () => null })
const editor = () => Promise.resolve({ default: () => null })
const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })

test("settings are listed by the plugin and are never a need", () => {
  const page = place.add("page", { title: "Page", uses: defineNeeds(settings), view })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", settings, contributes: [page] }), [place]))
  assert.deepEqual(manifest.contributes[0]?.uses, [{ id: "host/settings" }])
  assert.deepEqual(manifest.needs, [])
  assert.deepEqual(manifest.settings, [
    { kind: "value", name: "repository", title: "Repository", schema: { type: "string" }, default: "", for: "person" },
    { kind: "secret", name: "token", title: "Token", sendTo: ["https://api.example.com"], for: "person" },
  ])
})

test("settings that the plugin does not register are not exported", () => {
  const page = place.add("page", { title: "Page", uses: defineNeeds(settings), view })
  const other = defineSettings({ name: setting(Type.String(), { title: "Name", default: "" }) })
  for (const registered of [{}, { settings: other }]) {
    const plugin = definePlugin({ id: "a/b", ...registered, contributes: [page] })
    assert.deepEqual(problemsOf(inputFor(plugin, [place])).map(({ code, at }) => [code, at]), [["not-exported", "a/b/page"]])
  }
})

test("views keep the order of the author, each with its styles", () => {
  const page = place.add("page", { title: "Page", view: [{ load: editor, styles: "own" }, view] })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [page] }), [place]))
  assert.deepEqual(manifest.contributes[0]?.views?.map(({ web, styles }) => [web, styles]), [
    ["views/page.1.web.js", "own"], ["views/page.2.web.js", "shared"],
  ])
})

test("a limit stays in uses, and a need has only the contract", () => {
  const only = { schema: Type.Object({ to: Type.Array(Type.String()) }), required: true as const }
  const request = defineCapability("app/net.request", { input: Type.Object({}), output: Type.Null(), effect: "send", only })
  const limit = { to: ["https://api.example.com"] }
  const page = place.add("page", { title: "Page", uses: defineNeeds(request.with({ only: limit })), view })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [page] }), [place]))
  assert.deepEqual(manifest.contributes[0]?.uses, [{ id: "app/net.request", only: limit }])
  assert.deepEqual(Object.keys(manifest.needs[0] ?? {}), ["id", "contract"])
})

test("old names are listed, only inside the own namespace", () => {
  const count = defineState("a/b/count", { value: Type.Integer(), initial: 0, renamedFrom: ["a/b/number"] })
  const plugin = definePlugin({ id: "a/b", contributes: [] })
  assert.deepEqual(manifestOf(inputFor(plugin, [count])).state[0]?.renamedFrom, ["a/b/number"])
  const taken = definePoint("a/b/panels", { kind: tab, input: Type.Object({}), renamedFrom: ["c/d/panels"] })
  assert.deepEqual(problemsOf(inputFor(plugin, [taken])).map(({ code, at }) => [code, at]), [["foreign-name", "a/b/panels"]])
})

test("a spot lists its ways in the order of the author, and only a spot", () => {
  const title = definePoint("a/b/title", { kind: spot, input: Type.Object({}), at: ["after"] })
  const mark = title.add("mark", { at: "after", view })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [mark] }), [title]))
  assert.equal(manifest.opens.places[0]?.kind, "spot")
  assert.deepEqual(manifest.opens.places[0]?.at, ["after"])
  assert.ok(Value.Check(manifestSchema, manifest))
  assert.deepEqual(manifest.contributes[0]?.fields, { at: "after" })
  const input = Type.Object({})
  const both = definePoint("a/b/both", { kind: spot, input, at: ["around", "before"] })
  const listed = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [] }), [both, place])).opens.places
  assert.deepEqual(listed.map(({ id, at }) => [id, at]), [["a/b/both", ["around", "before"]], ["a/b/tabs", undefined]])
  assert.equal("at" in (listed[1] ?? {}), false)
  assert.throws(() => definePoint("a/b/none", { kind: spot, input, at: [] }), TypeError)
  assert.throws(() => definePoint("a/b/twice", { kind: spot, input, at: ["after", "after"] }), TypeError)
})

test("the order of .on() and .with() does not change the manifest", () => {
  const object = defineObject("app/note").from({ id: "id" })
  const read = defineCapability("app/notes.read", { input: Type.Object({ id: Type.String() }), output: Type.Null(), effect: "read", object })
  const manifest = (boundFirst: boolean) => {
    const use = (id: string, why: string) => (boundFirst ? read.on({ id }).with({ why }) : read.with({ why }).on({ id }))
    const page = place.add("page", { title: "Page", uses: defineNeeds(use("one", "b"), use("two", "a")), view })
    return manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [page] }), [place]))
  }
  assert.deepStrictEqual(manifest(false), manifest(true))
})

test("a readable state is not a state of the plugin, whatever its ID", () => {
  const readable = defineReadableState("a/b/count", { value: Type.Integer(), initial: 0 })
  assert.deepEqual(manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [] }), [readable])).state, [])
})

const output = Type.Null()

test("an opened definition keeps its export name, the smallest one when it has several", () => {
  const input = Type.Object({ id: Type.String() })
  const operation = defineOperation("a/b/save", { input, output })
  const hidden = defineState("a/b/own", { value: Type.String(), initial: "" })
  const shown = defineState("a/b/shown", { value: Type.String(), initial: "", allow: ["read"] })
  const plugin = definePlugin({ id: "a/b", contributes: [] })
  const definitions = [["b", operation], ["a", operation], ["own", hidden], ["shown", shown], ["helper", () => {}]] as const
  const manifest = manifestOf(inputFor(plugin, [], { definitions }))
  assert.deepEqual(manifest.opens.operations.map(({ exportName }) => exportName), ["a"])
  assert.deepEqual(manifest.state.map(({ id, exportName }) => [id, exportName]), [["a/b/own", undefined], ["a/b/shown", "shown"]])
  assert.equal("exportName" in (manifest.state[0] ?? {}), false)
  assert.ok(Value.Check(manifestSchema, manifest))
})

test("an item carries a copy of its place, also of a foreign one", () => {
  const theirs = definePoint("c/d/title", { kind: spot, input: Type.Object({ id: Type.String() }), at: ["after"] })
  const item = defineItem(theirs, "a/b/mark", { allow: ["change"] })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [] }), [], { definitions: [["mark", item]] }))
  assert.deepEqual(manifest.opens.items, [{
    id: "a/b/mark", exportName: "mark", place: "c/d/title", kind: "spot", at: ["after"], allow: ["change"],
    input: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
  }])
  assert.ok(Value.Check(manifestSchema, manifest))
})

test("export names are identifiers, and each stands for one definition", () => {
  const save = defineOperation("a/b/save", { input: Type.Object({}), output })
  const drop = defineOperation("a/b/drop", { input: Type.Object({}), output })
  const plugin = definePlugin({ id: "a/b", contributes: [] })
  const found = (...definitions: (readonly [string, unknown])[]) =>
    problemsOf(inputFor(plugin, [], { definitions })).map(({ code, at }) => [code, at])
  for (const name of ["default", "delete", "3d", "$x", "a-b", "x = 1; evil()", "a".repeat(101)]) {
    assert.deepEqual(found([name, save]), [["bad-export-name", "a/b/save"]], name)
  }
  assert.deepEqual(found(["a".repeat(100), save], ["_B1", drop]), [])
  assert.deepEqual(found(["x", save], ["x", drop]), [["duplicate-export", "a/b/drop"]])
  // A state that nobody else may read is not written into a contract package.
  assert.deepEqual(found(["default", defineState("a/b/own", { value: Type.String(), initial: "" })]), [])
})

test("public settings project only approved exact types without private values", () => {
  const projected = defineSettings({
    url: setting(Type.String(), { title: "private-title", default: "private-default", publicType: true }),
    key: secret({ title: "private-secret-title", sendTo: [{ setting: "url" }], publicType: true }),
    privateField: setting(Type.String(), { title: "private-field-title", default: "private-field-value" }),
  })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", settings: projected, contributes: [] }), []))
  assert.deepEqual(manifest.publicSettings, { format: 1, fields: [
    { kind: "secret", name: "key" }, { kind: "value", name: "url", schema: { type: "string" } },
  ] })
  const projection = JSON.stringify(manifest.publicSettings)
  assert.doesNotMatch(projection, /private-title|private-default|private-secret-title|privateField|private-field-value|sendTo/u)
})

test("public settings reject value-bearing schemas instead of widening them", () => {
  const projected = defineSettings({ mode: setting(Type.Literal("private-literal"), { title: "Mode", default: "private-literal", publicType: true }) })
  const problems = problemsOf(inputFor(definePlugin({ id: "a/b", settings: projected, contributes: [] }), []))
  assert.equal(problems[0]?.code, "settings-projection-unsupported")
  assert.doesNotMatch(JSON.stringify(problems), /private-literal/u)
})

test("public settings reject TypeBox-only modifiers and custom static types", () => {
  const optional = defineSettings({ item: setting(Type.Optional(Type.String()), { title: "Item", default: "x", publicType: true }) })
  const custom = defineSettings({ item: setting(Type.Unsafe<number>({ type: "string" }), { title: "Item", default: 1, publicType: true }) })
  const readonly = defineSettings({ item: setting(Type.Object({ value: Type.Readonly(Type.String()) }), { title: "Item", default: { value: "x" }, publicType: true }) })
  for (const settings of [optional, custom, readonly]) {
    const problems = problemsOf(inputFor(definePlugin({ id: "a/b", settings, contributes: [] }), []))
    assert.equal(problems[0]?.code, "settings-projection-unsupported")
  }
})
