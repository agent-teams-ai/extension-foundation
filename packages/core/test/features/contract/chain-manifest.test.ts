/// <reference types="node" />
// The chain plugins are fixtures of this feature, so their manifests are checked here.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import test from "node:test"
import type { DescribedContribution, Plugin } from "../../../src/features/contract/index.ts"
import { describeCapability, describePlugin } from "../../../src/features/describe/index.ts"
import type { BuiltView, DescribeInput } from "../../../src/features/describe/index.ts"
import { canonicalJson } from "../../../src/features/manifest/index.ts"
import type { Json, Manifest } from "../../../src/features/manifest/index.ts"
import { issues } from "./chain/app.ts"
import * as history from "./chain/history/contract.ts"
import historyPlugin from "./chain/history/plugin.ts"
import meetingsPlugin from "./chain/meetings/plugin.ts"
import * as projects from "./chain/projects/contract.ts"
import projectsPlugin from "./chain/projects/plugin.ts"
import readablePlugin from "./chain/readable/plugin.ts"
import rulesPlugin from "./chain/rules/plugin.ts"
import * as rulesState from "./chain/rules/state.ts"
import universalPlugin from "./chain/universal/plugin.ts"

type Loader = () => Promise<unknown>

/** What the builder knows about the files of a plugin. */
const built = (plugin: Plugin): Pick<DescribeInput, "fileOf" | "viewOf"> => {
  const files = new Map<Loader, string>()
  const views = new Map<Loader, BuiltView>()
  for (const { name, load, views: list = [] } of plugin.contributes) {
    if (load !== undefined) files.set(load, `logic/${name}.js`)
    for (const [index, view] of list.entries()) {
      const stem = `views/${name}.${index + 1}`
      // `panel.ts` is the one `mount` view of the chain; the others are default components.
      const component = { web: `${stem}.web.js`, shared: `${stem}.shared.js`, react: "^19.0.0", html: false }
      views.set(view.load, name === "risk" ? { web: `${stem}.web.js`, html: false } : component)
    }
  }
  return { fileOf: (load) => files.get(load), viewOf: (load) => views.get(load) }
}

const inputFor = (plugin: Plugin, definitions: DescribeInput["definitions"], extra: Partial<DescribeInput> = {}): DescribeInput => ({
  plugin, definitions,
  identity: { version: "1.0.0", title: "Test", builtWith: "0.2.0" },
  ...built(plugin),
  installed: [], environment: [], files: [],
  sha256: (text) => createHash("sha256").update(text).digest("hex"),
  ...extra,
})

const textOf = (manifest: Manifest): string => {
  const data: Json = JSON.parse(JSON.stringify(manifest))
  return canonicalJson(data)
}

const contract = (plugin: string) => ({ plugin, version: "1.0.0" })
const chain = [
  { name: "projects", title: "Projects", plugin: projectsPlugin, definitions: Object.entries(projects), installed: [] },
  { name: "history", title: "History", plugin: historyPlugin, definitions: Object.entries(history), installed: [contract("acme/projects")] },
  { name: "rules", title: "Rules", plugin: rulesPlugin, definitions: Object.entries(rulesState), installed: [contract("acme/projects"), contract("bob/history")] },
]

test("the chain plugins give the reference manifests byte for byte", () => {
  for (const { name, title, plugin, definitions, installed } of chain) {
    const reference: Manifest = JSON.parse(readFileSync(new URL(`../manifest/${name}.manifest.json`, import.meta.url), "utf8"))
    const identity = { version: "1.0.0", title, builtWith: "0.2.0" }
    const result = describePlugin(inputFor(plugin, definitions, { identity, installed, files: reference.files }))
    assert.ok(result.ok, JSON.stringify(result))
    assert.deepStrictEqual(result.manifest, reference, name)
    assert.equal(textOf(result.manifest), textOf(reference), name)
  }
})

const spied = (plugin: Plugin, loader: () => Loader): Plugin => ({
  ...plugin,
  contributes: plugin.contributes.map((contribution): DescribedContribution => ({
    ...contribution,
    ...(contribution.load === undefined ? {} : { load: loader() }),
    ...(contribution.views === undefined ? {} : { views: contribution.views.map((view) => ({ ...view, load: loader() })) }),
  })),
})

test("describing calls no file loader", () => {
  let calls = 0
  const loader = () => () => { calls += 1; return Promise.resolve({}) }
  const plugins = [projectsPlugin, historyPlugin, rulesPlugin, meetingsPlugin, readablePlugin, universalPlugin]
  for (const plugin of plugins) describePlugin(inputFor(spied(plugin, loader), []))
  assert.equal(calls, 0)
})

test("a described capability has the contract fingerprint of the manifest that needs it", () => {
  const result = describePlugin(inputFor(projectsPlugin, Object.entries(projects)))
  assert.ok(result.ok)
  const { manifest } = result
  const described = describeCapability(issues.create, (text) => createHash("sha256").update(text).digest("hex"))
  assert.equal(described.contract, manifest.needs.find(({ id }) => id === "acme/issues.create")?.contract)
  assert.equal(described.effect, "send")
  assert.deepEqual(described.object, { type: "acme/project", id: ["project"] })
  assert.ok(!("listed" in described) && !("only" in described) && !("returns" in described))
})
