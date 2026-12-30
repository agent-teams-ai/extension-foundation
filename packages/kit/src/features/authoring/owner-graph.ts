import { platform as nodePlatform, arch as nodeArch } from "node:process"
import { realpath } from "node:fs/promises"
import { dirname, isAbsolute, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { installedPackage, packageClosure, packageContent } from "../packing/index.ts"
import type { ManifestContractDependency } from "@extension-foundation/core"
import { ownerRuntimeGraph } from "./owner-runtime-graph.ts"
import type { Metafile } from "esbuild"
import { inspectOwnerTypes, verifyOwnerTypeEdges } from "./owner-type-graph.ts"
import { typescriptVersion } from "./typecheck.ts"

/** Resolve paths already captured in the closure; no project or package code is executed. */
const rootsOf = async (folder: string, closure: readonly ManifestContractDependency[]): Promise<readonly string[]> => {
  const roots = new Map<string, string>()
  const key = (path: readonly string[]): string => JSON.stringify(path)
  const first = closure.at(0)?.path.at(0)
  if (first === undefined) return [await realpath(folder)]
  roots.set(key([first]), await realpath(folder))
  for (const edge of closure.toSorted((a, b) => a.path.length - b.path.length)) {
    if (edge.absent === true) continue
    const parent = roots.get(key(edge.path.slice(0, -1)))
    const name = edge.path.at(-1)
    if (parent === undefined || name === undefined) throw new Error("owner closure has no parent")
    const found = await installedPackage(parent, name)
    if (found === undefined || found.data.name !== name || found.data.version !== edge.version) throw new Error(`owner closure changed: ${name}`)
    roots.set(key(edge.path), await realpath(found.folder))
  }
  return [...new Set(roots.values())]
}
const inside = (folder: string, file: string): boolean => {
  const path = relative(folder, file)
  return path !== ".." && !path.startsWith(`..${nodePlatform === "win32" ? "\\" : "/"}`) && !isAbsolute(path)
}

/** Inspect static graph before trusted describe; callers must re-identify it after describe. */
export async function inspectOwnerGraph(folder: string, ownerFolder: string, name: string, entry: string): Promise<{ readonly closure: readonly ManifestContractDependency[]; readonly runtime: Metafile["inputs"] }> {
  const initial = await packageContent(ownerFolder)
  const closure = await packageClosure(ownerFolder, name)
  const roots = await rootsOf(ownerFolder, closure)
  const runtime = await ownerRuntimeGraph(folder, entry)
  for (const file of Object.keys(runtime)) {
    const actual = await realpath(isAbsolute(file) ? file : `${folder}/${file}`)
    if (!roots.some((root) => inside(root, actual))) throw new Error(`runtime file outside admitted owners: ${file}`)
  }
  const compiler = await installedPackage(folder, "typescript")
  const nativeName = `@typescript/typescript-${nodePlatform}-${nodeArch}`
  const native = compiler === undefined ? undefined : await installedPackage(await realpath(compiler.folder), nativeName)
  const reference = await installedPackage(dirname(fileURLToPath(import.meta.url)), "typescript")
  const referenceNative = reference === undefined ? undefined : await installedPackage(await realpath(reference.folder), nativeName)
  if (compiler === undefined || compiler.data.version !== typescriptVersion || native === undefined || native.data.version !== typescriptVersion ||
    reference === undefined || reference.data.version !== typescriptVersion || referenceNative === undefined || referenceNative.data.version !== typescriptVersion ||
    await packageContent(compiler.folder) !== await packageContent(reference.folder) ||
    await packageContent(native.folder) !== await packageContent(referenceNative.folder)) {
    throw new Error(`owner type graph requires the verified TypeScript ${typescriptVersion} toolchain`)
  }
  const types = await inspectOwnerTypes(folder, [entry], 30000)
  await verifyOwnerTypeEdges(types, roots, [compiler.folder, native.folder])
  if (initial !== await packageContent(ownerFolder) || JSON.stringify(closure) !== JSON.stringify(await packageClosure(ownerFolder, name))) {
    throw new Error(`owner graph changed while reading ${entry}`)
  }
  return { closure, runtime }
}
