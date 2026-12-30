import { platform as nodePlatform } from "node:process"
import { readFile, realpath } from "node:fs/promises"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"
import type { Metafile } from "esbuild"
import { parseSync } from "oxc-parser"
import { installedPackage, packageContent, readJson } from "../packing/index.ts"

const packageName = (entry: string): string => {
  const parts = entry.split("/")
  return entry.startsWith("@") ? parts.slice(0, 2).join("/") : parts.at(0) ?? ""
}
const inside = (folder: string, path: string): boolean => {
  const at = relative(folder, path)
  return at !== ".." && !at.startsWith(`..${nodePlatform === "win32" ? "\\" : "/"}`) && !isAbsolute(at)
}
const packageRoot = async (file: string): Promise<{ folder: string; data: NonNullable<Awaited<ReturnType<typeof readJson>>> }> => {
  for (let at = dirname(file); ; at = dirname(at)) {
    const data = await readJson(join(at, "package.json"))
    if (data !== undefined) return { folder: await realpath(at), data }
    if (dirname(at) === at) throw new Error(`owner file has no package: ${file}`)
  }
}
const declared = (data: unknown, name: string): boolean =>
  typeof data === "object" && data !== null && name in data

/** Static runtime edges only. This does not establish the declaration graph. */
export async function ownerRuntimeGraph(folder: string, entry: string): Promise<Metafile["inputs"]> {
  const built = await build({ stdin: { contents: `import * as owner from ${JSON.stringify(entry)}; console.log(owner)`,
    resolveDir: folder, loader: "js" }, absWorkingDir: folder, bundle: true, write: false, metafile: true,
    platform: "node", format: "esm", preserveSymlinks: true, logLevel: "silent" })
  const inputs = new Map(Object.entries(built.metafile.inputs))
  const files = Object.keys(built.metafile.inputs).filter((file) => file !== "<stdin>")
  const owners = new Map<string, Awaited<ReturnType<typeof packageRoot>>>()
  // Only Kit's own installed TypeBox bytes receive the pinned-base exception.
  const kitTypebox = await installedPackage(dirname(fileURLToPath(import.meta.url)), "typebox")
  const kitTypeboxDigest = kitTypebox === undefined ? undefined : await packageContent(kitTypebox.folder)
  const baseIdentities = new Map<string, boolean>()
  for (const file of files) {
    const path = await realpath(resolve(folder, file))
    const owner = await packageRoot(path)
    owners.set(file, owner)
    let trustedBase = baseIdentities.get(owner.folder)
    if (trustedBase === undefined) {
      trustedBase = owner.data.name === "typebox" && kitTypebox !== undefined && owner.data.version === kitTypebox.data.version &&
        await packageContent(owner.folder) === kitTypeboxDigest
      baseIdentities.set(owner.folder, trustedBase)
    }
    if (trustedBase) continue
    const parsed = parseSync(path, await readFile(path, "utf8"), { sourceType: "module" })
    if (parsed.errors.length !== 0) throw new Error(`cannot parse owner runtime: ${path}`)
    const nameOf = (value: unknown): unknown =>
      typeof value === "object" && value !== null && "name" in value ? value.name : undefined
    const visit = (value: unknown, parent?: unknown, grandparent?: unknown, great?: unknown, call?: unknown): void => {
      if (typeof value !== "object" || value === null) return
      if (Array.isArray(value)) { for (const item of value) visit(item, parent, grandparent, great, call); return }
      if ("type" in value && value.type === "ImportExpression") throw new Error(`dynamic owner import: ${path}`)
      if ("type" in value && value.type === "MetaProperty") throw new Error(`unsupported owner meta access: ${path}`)
      if ("type" in value && value.type === "Identifier" && "name" in value) {
        const name = value.name
        const p = typeof parent === "object" && parent !== null ? parent : {}
        const g = typeof grandparent === "object" && grandparent !== null ? grandparent : {}
        const member = "type" in p && p.type === "MemberExpression" && "object" in p && p.object === value &&
          "computed" in p && p.computed === false && "property" in p
        const exportName = "type" in p && p.type === "ExportSpecifier" && "exported" in p && p.exported === value
        const safeFunction = exportName || member && "property" in p && nameOf(p.property) === "prototype" &&
          "type" in g && g.type === "MemberExpression" && "object" in g && g.object === parent &&
          "property" in g && nameOf(g.property) === "toString" &&
          typeof great === "object" && great !== null && "type" in great && great.type === "MemberExpression" &&
          "object" in great && great.object === grandparent && "property" in great && nameOf(great.property) === "call" &&
          typeof call === "object" && call !== null && "type" in call && call.type === "CallExpression" && "callee" in call && call.callee === great
        const safeGlobal = member && "property" in p && typeof nameOf(p.property) === "string" &&
          !["eval", "Function", "require", "process"].includes(String(nameOf(p.property)))
        if (name === "require" || name === "eval" || name === "global" ||
          (name === "Function" && !safeFunction) || (name === "globalThis" && !safeGlobal)) {
          throw new Error(`unsupported owner loader: ${path}`)
        }
      }
      if ("type" in value && value.type === "MemberExpression" && "property" in value) {
        const property = value.property
        if (nameOf(property) === "constructor" || (typeof property === "object" && property !== null &&
          "value" in property && property.value === "constructor")) throw new Error(`unsupported owner constructor access: ${path}`)
        if ("computed" in value && value.computed === true && !(typeof property === "object" && property !== null &&
          "type" in property && property.type === "Literal")) throw new Error(`unsupported owner computed access: ${path}`)
      }
      for (const child of Object.values(value)) visit(child, value, parent, grandparent, great)
    }
    visit(parsed.program)
  }
  for (const file of files) {
    const owner = owners.get(file)!
    for (const edge of inputs.get(file)!.imports) {
      if (edge.kind !== "import-statement" || edge.external === true) throw new Error(`unsupported owner import: ${file}`)
      const target = owners.get(edge.path)
      if (target === undefined) throw new Error(`owner import outside graph: ${file}`)
      const specifier = edge.original ?? ""
      if (specifier.startsWith(".")) {
        if (owner.folder !== target.folder || !inside(owner.folder, await realpath(resolve(folder, edge.path)))) {
          throw new Error(`owner relative import leaves its package: ${file}`)
        }
      } else {
        const name = packageName(specifier)
        if (![owner.data.dependencies, owner.data.optionalDependencies, owner.data.peerDependencies].some((field) => declared(field, name))) {
          throw new Error(`owner import ${specifier} is undeclared in ${file}`)
        }
        const installed = await installedPackage(owner.folder, name)
        if (installed === undefined || await realpath(installed.folder) !== target.folder || installed.data.name !== name) {
          throw new Error(`owner import ${specifier} resolves ambiguously in ${file}`)
        }
      }
    }
  }
  return Object.fromEntries(files.toSorted().map((file) => [file, inputs.get(file)!]))
}

export async function inspectOwnerRuntime(folder: string, entry: string): Promise<readonly string[]> {
  return Object.keys(await ownerRuntimeGraph(folder, entry))
}

/** Compare the admitted edges to the actual describe bundle before running it. */
export function matchesOwnerRuntime(expected: Metafile["inputs"], actual: Metafile["inputs"], guard: string): boolean {
  return Object.entries(expected).every(([file, input]) => {
    const found = new Map(Object.entries(actual)).get(file)
    if (found === undefined) return false
    return JSON.stringify(found.imports.filter((edge) => !(edge.external === true && edge.path === guard))) === JSON.stringify(input.imports)
  })
}
