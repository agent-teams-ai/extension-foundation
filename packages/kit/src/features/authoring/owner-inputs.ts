import { platform as nodePlatform } from "node:process"
import { realpath, stat } from "node:fs/promises"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { isVersion } from "@extension-foundation/core"
import { graphOf, relativeGraph } from "./graph.ts"
import { inspectOwnerGraph } from "./owner-graph.ts"
import { isPackageName } from "./create.ts"
import { installedPackage, packageContent, readJson, verifyProjectOwner } from "../packing/index.ts"

export interface OwnerInput {
  readonly package: string
  readonly version: string
  readonly entry: string
  readonly digest: string
  readonly closure: readonly import("@extension-foundation/core").ManifestContractDependency[]
  readonly runtime: import("esbuild").Metafile["inputs"]
}

const packageName = (entry: string): string => {
  const parts = entry.split("/")
  return entry.startsWith("@") ? parts.slice(0, 2).join("/") : parts.at(0) ?? ""
}
const hasCore = (data: { readonly dependencies?: unknown; readonly peerDependencies?: unknown }): boolean =>
  [data.dependencies, data.peerDependencies].some((value) => typeof value === "object" && value !== null && "@extension-foundation/core" in value)
const exists = async (path: string): Promise<boolean> => stat(path).then(() => true, () => false)

/** Inspect only package entries already statically imported by the author's definition graph. */
export async function ownerInputs(folder: string): Promise<readonly OwnerInput[]> {
  const entries = (await Promise.all(["plugin.ts", "contract.ts", "state.ts"].map(async (name) => await exists(join(folder, name)) ? [name] : []))).flat()
  if (entries.length === 0) return []
  const project = await readJson(join(folder, "package.json"))
  const declared = new Set([project?.dependencies, project?.devDependencies].flatMap((value) =>
    typeof value === "object" && value !== null ? Object.keys(value) : []))
  const graph = new Map(Object.entries(await graphOf(folder, entries)))
  const root = await realpath(folder)
  const outside = (path: string): boolean => path === ".." || path.startsWith(`..${nodePlatform === "win32" ? "\\" : "/"}`) || isAbsolute(path)
  const pending = [...entries]
  const visited = new Set<string>()
  const packages = new Set<string>()
  while (pending.length > 0) {
    const file = pending.pop()
    if (file === undefined || visited.has(file)) continue
    visited.add(file)
    for (const edge of graph.get(file)?.imports ?? []) {
      if (edge.kind !== "import-statement") continue
      if (edge.external === true && (isAbsolute(edge.path) || /^\.{1,2}(?:\/|$)/u.test(edge.path))) {
        const target = resolve(folder, dirname(file), edge.path)
        if (outside(relative(resolve(folder), target))) throw new Error(`local import ${edge.path} leaves the plugin folder`)
        const local = await relativeGraph(folder, target)
        if (outside(relative(root, await realpath(resolve(folder, local.entry))))) {
          throw new Error(`local import ${edge.path} leaves the plugin folder`)
        }
        for (const [key, value] of Object.entries(local.inputs)) graph.set(key, value)
        pending.push(local.entry)
      } else if (edge.external === true) packages.add(edge.path)
      else if (graph.has(edge.path)) pending.push(edge.path)
    }
  }
  const imports = [...packages].toSorted()
  const found: OwnerInput[] = []
  for (const entry of imports) {
    const name = packageName(entry)
    if (!isPackageName(name) || (name === "@extension-foundation/core" && entry !== name)) continue
    if (!declared.has(name)) throw new Error(`owner import ${entry} is not a declared dependency`)
    const installed = await installedPackage(folder, name)
    if (installed === undefined || (name !== "@extension-foundation/core" && !hasCore(installed.data))) continue
    const version = installed.data.version
    if (installed.data.name !== name) throw new Error(`owner package ${name} has a different package identity`)
    if (typeof version !== "string" || !isVersion(version)) throw new Error(`owner package ${name} has no exact version`)
    const digest = await packageContent(installed.folder)
    await verifyProjectOwner(folder, name, version, digest)
    const graph = await inspectOwnerGraph(folder, installed.folder, name, entry)
    found.push({ package: name, version, entry, digest, ...graph })
  }
  return found
}
