import { readdir } from "node:fs/promises"
import { isBuiltin } from "node:module"
import { join } from "node:path"
import { build } from "esbuild"
import type { Metafile } from "esbuild"
import type { Problem } from "@extension-foundation/core"
import { inlined } from "../views/index.ts"
import { problem } from "./answer.ts"

/** The files that the entries import, by relative paths only; packages stay outside. Paths are from the folder. */
const buildGraph = async (folder: string, entries: readonly string[]): Promise<Metafile> => {
  const result = await build({
    entryPoints: [...entries], absWorkingDir: folder, outdir: "kit-graph", bundle: true, write: false, metafile: true,
    format: "esm", platform: "node", packages: "external", jsx: "automatic", logLevel: "silent",
    loader: Object.fromEntries(inlined.map((extension) => [extension, "empty" as const])),
  })
  return result.metafile
}

export async function graphOf(folder: string, entries: readonly string[]): Promise<Metafile["inputs"]> {
  return (await buildGraph(folder, entries)).inputs
}

/** Resolve an elided relative TypeScript import using the same build options as the definition graph. */
export async function relativeGraph(folder: string, entry: string): Promise<{ readonly entry: string; readonly inputs: Metafile["inputs"] }> {
  const graph = await buildGraph(folder, [entry])
  const entries = Object.values(graph.outputs).flatMap(({ entryPoint }) => entryPoint === undefined ? [] : [entryPoint])
  const resolved = entries.at(0)
  if (entries.length !== 1 || resolved === undefined) throw new Error(`cannot resolve local import ${entry}`)
  return { entry: resolved, inputs: graph.inputs }
}

const isOutside = (path: string): boolean => path.startsWith("../")

/** `plugin.ts` and what it imports statically may not reach a file outside the plugin folder. */
export async function missingContracts(folder: string, entries: readonly string[]): Promise<readonly Problem[]> {
  const inputs = await graphOf(folder, entries)
  return Object.entries(inputs).flatMap(([file, { imports }]) => (isOutside(file) ? [] : imports)
    .filter(({ external, kind, path }) => external !== true && kind !== "dynamic-import" && isOutside(path))
    .map(({ original }) => problem("missing-contract", file, `"${original}" leaves the plugin folder`,
      "add the contract package of the other plugin and import it by name")))
}

const forbidden = (path: string, external: boolean): boolean => external
  ? isBuiltin(path) || /^(?:react|react-dom|@extension-foundation\/host)(?:\/|$)/u.test(path)
  : /^(?:views|connect)\//u.test(path)

const sourcesIn = async (folder: string, directory: string): Promise<readonly string[]> => {
  const entries = await readdir(join(folder, directory), { recursive: true }).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return []
    throw error
  })
  return entries.filter((name) => /\.tsx?$/u.test(name)).map((name) => `${directory}/${name.replaceAll("\\", "/")}`)
}

/** `logic/` and the steps import no page, framework, application or Host, also not through a file of the author. */
export async function logicBorder(folder: string, steps: readonly string[] = []): Promise<readonly Problem[]> {
  const logic = [...new Set([...await sourcesIn(folder, "logic"), ...steps])]
  if (logic.length === 0) return []
  const inputs = await graphOf(folder, logic)
  return Object.entries(inputs).flatMap(([file, { imports }]) => imports
    .filter(({ external, path }) => forbidden(path, external === true))
    .map(({ original, path }) => problem("logic-border", file, `logic imports "${original ?? path}"`,
      "keep drawing, connectors and Node outside of logic/ and steps")))
}
