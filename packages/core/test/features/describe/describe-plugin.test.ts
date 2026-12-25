/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import type { TSchema } from "typebox"
import { canonicalJson } from "../../../src/features/manifest/index.ts"
import {
  defineCapability, defineNeeds, defineOperation, definePlugin, definePoint, defineState, tab,
} from "../../../src/features/contract/index.ts"
import { describePlugin } from "../../../src/features/describe/index.ts"
import * as history from "../contract/chain/history/contract.ts"
import historyPlugin from "../contract/chain/history/plugin.ts"
import meetingsPlugin from "../contract/chain/meetings/plugin.ts"
import * as projects from "../contract/chain/projects/contract.ts"
import projectsPlugin from "../contract/chain/projects/plugin.ts"
import readablePlugin from "../contract/chain/readable/plugin.ts"
import rulesPlugin from "../contract/chain/rules/plugin.ts"
import * as rulesState from "../contract/chain/rules/state.ts"
import universalPlugin from "../contract/chain/universal/plugin.ts"
import { expected, inputFor, manifestOf, spied } from "./support.ts"
import type { Extra } from "./support.ts"

const contract = (name: string) => ({ plugin: name, version: "1.0.0" })
const chain = [
  { name: "projects", title: "Projects", plugin: projectsPlugin, definitions: Object.values(projects), installed: [] },
  { name: "history", title: "History", plugin: historyPlugin, definitions: Object.values(history), installed: [contract("acme/projects")] },
  { name: "rules", title: "Rules", plugin: rulesPlugin, definitions: Object.values(rulesState), installed: [contract("acme/projects"), contract("bob/history")] },
]

test("the chain plugins give the reference manifests byte for byte", () => {
  for (const { name, title, plugin, definitions, installed } of chain) {
    const reference = expected(name)
    const identity = { version: "1.0.0", title, builtWith: "0.2.0" }
    const manifest = manifestOf(inputFor(plugin, definitions, { identity, installed, files: reference.files }))
    assert.equal(canonicalJson({ ...manifest }), canonicalJson({ ...reference }), name)
  }
})

const load = () => Promise.resolve({ run: async () => null })
const view = () => Promise.resolve({ default: () => null })
const output = Type.Null()

const ordered = (reverse: boolean) => {
  const properties: [string, TSchema][] = [["alpha", Type.String()], ["beta", Type.Number()]]
  const input = Type.Object(Object.fromEntries(reverse ? properties.toReversed() : properties))
  const first = defineCapability("app/notes.read", { input, output, effect: "read" })
  const second = defineCapability("app/notes.write", { input, output, effect: "change" })
  const place = definePoint("a/b/tabs", { kind: tab, input })
  const operation = defineOperation("a/b/save", { input, output, uses: reverse ? [second, first] : [first, second] })
  const state = defineState("a/b/count", { value: Type.Integer(), initial: 0 })
  const contributes = [
    place.add("page", { title: "Page", icon: "star", uses: reverse ? defineNeeds(second, first) : defineNeeds(first, second), view }),
    operation.handle("main", { run: load }),
  ]
  const plugin = definePlugin({ id: "a/b", contributes: reverse ? contributes.toReversed() : contributes })
  const definitions = [place, operation, state]
  return inputFor(plugin, reverse ? definitions.toReversed() : definitions)
}

test("reordered object fields, needs, definitions and contributions give the same manifest", () => {
  assert.equal(canonicalJson({ ...manifestOf(ordered(true)) }), canonicalJson({ ...manifestOf(ordered(false)) }))
})

const fingerprint = (input: TSchema, extra: Extra = {}): string => {
  const read = defineCapability("app/notes.read", { input, output, effect: "read" })
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const plugin = definePlugin({ id: "a/b", contributes: [place.add("page", { title: "Page", uses: defineNeeds(read), view })] })
  return manifestOf(inputFor(plugin, [place], extra)).needs[0]?.contract ?? ""
}

test("a fingerprint ignores texts and follows types", () => {
  const described = (text: string) => Type.Object({ title: Type.String({ description: text, title: text, examples: [text] }) }, { description: text })
  assert.match(fingerprint(described("one")), /^sha256:[0-9a-f]{64}$/)
  assert.equal(fingerprint(described("two")), fingerprint(described("one")))
  // A property that is named like a text keyword is a field, not a text.
  assert.notEqual(fingerprint(Type.Object({ title: Type.Number() })), fingerprint(described("one")))
  assert.notEqual(fingerprint(Type.Object({})), fingerprint(described("one")))
})

test("a record becomes additionalProperties, in a copy of the schema", () => {
  const input = Type.Object({ tags: Type.Record(Type.String(), Type.Number()) })
  const place = definePoint("a/b/tabs", { kind: tab, input })
  const manifest = manifestOf(inputFor(definePlugin({ id: "a/b", contributes: [] }), [place]))
  const stored = manifest.opens.places[0]?.input
  assert.deepEqual(stored?.["properties"], { tags: { type: "object", additionalProperties: { type: "number" } } })
  assert.notEqual(stored?.["required"], input.required)
})

test("describing calls no file loader", () => {
  let calls = 0
  const loader = () => () => { calls += 1; return Promise.resolve({}) }
  const plugins = [projectsPlugin, historyPlugin, rulesPlugin, meetingsPlugin, readablePlugin, universalPlugin]
  for (const plugin of plugins) describePlugin(inputFor(spied(plugin, loader), []))
  assert.equal(calls, 0)
})

test("a required plugin is optional only when every link to it is optional", () => {
  const save = defineOperation("c/d/save", { input: Type.Object({}), output })
  const drop = defineOperation("c/d/drop", { input: Type.Object({}), output })
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const make = (optional: boolean) => {
    const plugin = definePlugin({ id: "a/b", contributes: [
      place.add("one", { title: "One", uses: defineNeeds(save.with({ optional: true })), view }),
      place.add("two", { title: "Two", uses: defineNeeds(drop.with({ optional })), view }),
    ] })
    return manifestOf(inputFor(plugin, [place], { installed: [contract("c/d")] })).requires
  }
  const contributions = ["a/b/one", "a/b/two"]
  assert.deepEqual(make(true), [{ plugin: "c/d", range: ">=1.0.0", contributions, optional: true }])
  assert.deepEqual(make(false), [{ plugin: "c/d", range: ">=1.0.0", contributions, optional: false }])
})
