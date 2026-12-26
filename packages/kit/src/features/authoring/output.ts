import { createHash } from "node:crypto"
import { join } from "node:path"
import { build } from "esbuild"
import type { BuiltView, Manifest, Problem } from "@extension-foundation/core"
import { buildViews } from "../views/index.ts"
import { problem } from "./answer.ts"
import type { Source } from "./probe.ts"

export interface Output {
  /** The manifest with its files and with the built views. */
  readonly manifest: Manifest
  readonly files: ReadonlyMap<string, Uint8Array>
  readonly problems: readonly Problem[]
}

/** One file that runs without `node_modules`; no comments, so that no local path gets into it. */
const logicFile = async (folder: string, file: string): Promise<Uint8Array> => {
  const result = await build({
    entryPoints: [join(folder, file)], absWorkingDir: folder, bundle: true, write: false, format: "esm",
    platform: "neutral", mainFields: ["module", "main"], minifyWhitespace: true, legalComments: "none", logLevel: "silent",
  })
  const [built] = result.outputFiles
  if (built === undefined) throw new Error(`${file} built into nothing`)
  return built.contents
}

const purposeOf = (path: string): Manifest["files"][number]["purpose"] => {
  if (path.startsWith("logic/")) return "logic"
  return path.endsWith(".css") ? "style" : "view"
}

const entryOf = (path: string, bytes: Uint8Array): Manifest["files"][number] => ({
  path, size: bytes.length, digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`, purpose: purposeOf(path),
})

const failureOf = (file: string, error: unknown): Problem => {
  if (!(error instanceof Error)) throw error
  return error.message.startsWith("page-style")
    ? problem("page-style", file, error.message, "give the view its own styles, or style only its elements")
    : problem("load-failed", file, error.message, "import only what a plugin may use")
}

interface Sources { readonly folder: string; readonly manifest: Manifest; readonly sources: readonly Source[] }

interface Built {
  readonly files: Map<string, Uint8Array>
  /** By the full contribution ID and the position of the view. */
  readonly views: Map<string, BuiltView>
  readonly problems: Problem[]
}

const buildOne = async ({ folder, manifest }: Sources, { contribution, file, view }: Source, built: Built) => {
  if (view === undefined) {
    built.files.set(`logic/${contribution}.js`, await logicFile(folder, file))
    return
  }
  const made = await buildViews(file, {
    packageRoot: folder, pluginId: manifest.id, name: contribution, index: view.index, styles: view.styles,
  })
  for (const [path, bytes] of made.files) built.files.set(path, bytes)
  built.views.set(`${manifest.id}/${contribution}#${view.index}`, made.view)
}

const withViews = (manifest: Manifest, views: ReadonlyMap<string, BuiltView>): Manifest["contributes"] =>
  manifest.contributes.map((entry) => entry.views === undefined ? entry : {
    ...entry,
    views: entry.views.map((view, index) => ({ ...views.get(`${entry.id}#${index + 1}`) ?? view, styles: view.styles })),
  })

export async function buildOutput(input: Sources): Promise<Output> {
  const built: Built = { files: new Map(), views: new Map(), problems: [] }
  for (const source of input.sources) {
    try {
      await buildOne(input, source, built)
    } catch (error) {
      built.problems.push(failureOf(source.file, error))
    }
  }
  const files = [...built.files].map(([path, bytes]) => entryOf(path, bytes))
    .toSorted((left, right) => (left.path < right.path ? -1 : 1))
  const manifest = { ...input.manifest, contributes: withViews(input.manifest, built.views), files }
  return { manifest, files: built.files, problems: built.problems }
}
