/// <reference types="node" />
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import type { DescribedContribution, Plugin } from "../../../src/features/contract/index.ts"
import { describePlugin } from "../../../src/features/describe/index.ts"
import type { BuiltView, DescribeInput } from "../../../src/features/describe/index.ts"
import type { Manifest, Problem } from "../../../src/features/manifest/index.ts"

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

export const expected = (name: string): Manifest =>
  JSON.parse(readFileSync(new URL(`../manifest/${name}.manifest.json`, import.meta.url), "utf8"))

type Loader = () => Promise<unknown>
const loaders = (plugin: Plugin): { readonly files: Map<Loader, string>; readonly views: Map<Loader, BuiltView> } => {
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
  return { files, views }
}

export type Extra = Partial<Omit<DescribeInput, "plugin">>

export const inputFor = (plugin: Plugin, definitions: readonly unknown[], extra: Extra = {}): DescribeInput => {
  const { files, views } = loaders(plugin)
  return {
    plugin, definitions,
    identity: { version: "1.0.0", title: "Test", builtWith: "0.2.0" },
    fileOf: (load) => files.get(load),
    viewOf: (load) => views.get(load),
    installed: [], environment: [], files: [],
    sha256,
    ...extra,
  }
}

export const manifestOf = (input: DescribeInput): Manifest => {
  const result = describePlugin(input)
  if (!result.ok) throw new Error(JSON.stringify(result.problems))
  return result.manifest
}

export const problemsOf = (input: DescribeInput): readonly Problem[] => {
  const result = describePlugin(input)
  return result.ok ? [] : result.problems
}

export const spied = (plugin: Plugin, loader: () => Loader): Plugin => ({
  ...plugin,
  contributes: plugin.contributes.map((contribution): DescribedContribution => ({
    ...contribution,
    ...(contribution.load === undefined ? {} : { load: loader() }),
    ...(contribution.views === undefined ? {} : { views: contribution.views.map((view) => ({ ...view, load: loader() })) }),
  })),
})
