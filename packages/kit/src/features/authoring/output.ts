import { createHash } from "node:crypto"
import { lstat } from "node:fs/promises"
import { join } from "node:path"
import { build } from "esbuild"
import type { BuiltView, Manifest, Problem } from "@extension-foundation/core"
import { buildViews } from "../views/index.ts"
import { problem } from "./answer.ts"
import { destination } from "./reports.ts"
import type { Source } from "./probe.ts"

export interface Output {
  /** The manifest with its files and with the built views. */
  readonly manifest: Manifest
  readonly files: ReadonlyMap<string, Uint8Array>
  readonly problems: readonly Problem[]
}

/** One file that runs without `node_modules`; no comments, so that no local path gets into it. */
const logicFile = async (folder: string, file: string) => {
  const result = await build({
    entryPoints: [join(folder, file)], absWorkingDir: folder, bundle: true, write: false, format: "esm",
    platform: "neutral", mainFields: ["module", "main"], minifyWhitespace: true, legalComments: "none", logLevel: "silent", metafile: true,
  })
  const [built] = result.outputFiles
  if (built === undefined) throw new Error(`${file} built into nothing`)
  const runs = Object.values(result.metafile.outputs).some(({ exports }) => exports.includes("run"))
  return { bytes: built.contents, runs }
}

const purposeOf = (path: string): Manifest["files"][number]["purpose"] => {
  if (path.startsWith("logic/") || path.startsWith("steps/")) return "logic"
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

const buildOne = async ({ folder, manifest }: Sources, source: Source, built: Built) => {
  if (source.kind === "step") {
    built.files.set(destination(source), (await logicFile(folder, source.file)).bytes)
    return
  }
  const { contribution, file, view } = source
  if (view === undefined) {
    const { bytes, runs } = await logicFile(folder, file)
    built.files.set(destination(source), bytes)
    // The Host calls `run` of this file.
    if (!runs) built.problems.push(problem("contribution-without-run", file, `${file} exports no run function`, "export a function named run"))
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
    views: entry.views.map((view, index) => ({ ...views.get(`${entry.id}#${index + 1}`) ?? view, styles: view.styles, ...(view.components === undefined ? {} : { components: view.components }) })),
  })

/** A loader may name a regular source in the admitted project. Check every component before bundling. */
const projectFile = async (folder: string, file: string): Promise<boolean> => {
  const parts = file.split("/")
  if (parts.some((part) => !part || part === "." || part === ".." || part === "node_modules" || /[:\\\u0000]/u.test(part))) return false
  let path = folder
  for (const [index, part] of parts.entries()) {
    path = join(path, part)
    const entry = await lstat(path).catch(() => undefined)
    if (!entry || (index + 1 === parts.length ? !entry.isFile() || entry.nlink !== 1 : !entry.isDirectory())) return false
  }
  return true
}

export async function buildOutput(input: Sources): Promise<Output> {
  const built: Built = { files: new Map(), views: new Map(), problems: [] }
  for (const { file } of input.sources) {
    if (!await projectFile(input.folder, file)) {
      const invalid = problem("bad-report", "plugin.ts", "a loader names a missing, linked or external source",
        "import a regular source file inside the project")
      return { manifest: input.manifest, files: built.files, problems: [invalid] }
    }
  }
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
