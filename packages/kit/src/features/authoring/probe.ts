import { createHash } from "node:crypto"
import { stdout } from "node:process"
import { describePlugin } from "@extension-foundation/core"
import type { DescribeInput, Manifest, Plugin, Problem } from "@extension-foundation/core"
import { effects } from "./guard.ts"

/** A file of the plugin that a contribution loads, as `plugin.ts` names it. */
export interface Source {
  readonly contribution: string
  /** Relative to the plugin folder. */
  readonly file: string
  readonly view?: { readonly index: number; readonly styles: "shared" | "own" | "frame" }
}

export type Probed =
  | { readonly ok: true; readonly manifest: Manifest; readonly sources: readonly Source[]; readonly effects: readonly string[] }
  | { readonly ok: false; readonly problems: readonly Problem[]; readonly effects: readonly string[] }

export interface ProbeInput extends Pick<DescribeInput, "plugin" | "definitions" | "identity" | "installed"> {
  readonly marker: string
}

type Loader = () => Promise<unknown>

/** The loaders of `plugin.ts` are replaced by ones that only say which file they would load. */
const fileNamed = async (load: Loader): Promise<string | undefined> => {
  const loaded = await load().catch(() => undefined)
  const mark = (loaded as { readonly default?: { readonly kitLoad?: unknown } } | undefined)?.default?.kitLoad
  return typeof mark === "string" ? mark : undefined
}

const sourcesOf = async (plugin: Plugin): Promise<ReadonlyMap<Loader, Source>> => {
  const sources = new Map<Loader, Source>()
  for (const { name, load, views = [] } of plugin.contributes) {
    const loaders = [
      ...(load === undefined ? [] : [{ load, view: undefined }]),
      ...views.map(({ load, styles }, index) => ({ load, view: { index: index + 1, styles } })),
    ]
    for (const { load, view } of loaders) {
      const file = await fileNamed(load)
      if (file !== undefined) sources.set(load, { contribution: name, file, ...(view === undefined ? {} : { view }) })
    }
  }
  return sources
}

const viewPath = ({ contribution, view }: Source): string => `views/${contribution}.${view?.index ?? 1}.web.js`

const describe = async (input: ProbeInput): Promise<Probed> => {
  const { plugin, definitions, identity, installed } = input
  const sources = await sourcesOf(plugin)
  const described = describePlugin({
    plugin, definitions, installed,
    identity: { ...identity, title: identity.title || plugin.id.split("/").at(-1) || plugin.id },
    fileOf: (load) => {
      const source = sources.get(load)
      return source === undefined ? undefined : `logic/${source.contribution}.js`
    },
    viewOf: (load) => {
      const source = sources.get(load)
      return source === undefined ? undefined : { web: viewPath(source), html: false }
    },
    environment: [], files: [], sha256: (text) => createHash("sha256").update(text).digest("hex"),
  })
  return described.ok
    ? { ok: true, manifest: described.manifest, sources: [...sources.values()], effects }
    : { ok: false, problems: described.problems, effects }
}

export async function report(input: ProbeInput): Promise<void> {
  const probed = await describe(input)
  stdout.write(`\n${input.marker}${JSON.stringify(probed)}`)
}
