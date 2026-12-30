import { createHash } from "node:crypto"
import { readdir, readFile, realpath, stat } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { satisfies, validRange } from "semver"
import { canonicalJson, isVersion } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { ownerArchiveFiles } from "./read-archive.ts"

export interface PackageData {
  readonly name?: unknown; readonly version?: unknown; readonly displayName?: unknown; readonly plugin?: unknown
  readonly dependencies?: unknown; readonly devDependencies?: unknown; readonly peerDependencies?: unknown
  readonly optionalDependencies?: unknown; readonly peerDependenciesMeta?: unknown
}
export interface InstalledPackage { readonly folder: string; readonly data: PackageData }
const isMissing = (error: unknown): boolean => error instanceof Error && "code" in error && error.code === "ENOENT"
export const readJson = async (path: string): Promise<PackageData | undefined> => {
  try {
    const data: unknown = JSON.parse(await readFile(path, "utf8"))
    return typeof data === "object" && data !== null ? data : undefined
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
}
/** The package as resolved from this folder, searching node_modules upward. */
export async function installedPackage(from: string, name: string): Promise<InstalledPackage | undefined> {
  for (let at = from; ; at = dirname(at)) {
    const folder = join(at, "node_modules", name)
    const data = await readJson(join(folder, "package.json"))
    if (data !== undefined) return { folder, data }
    if (dirname(at) === at) return undefined
  }
}

interface IdentifiedFile { readonly path: string; readonly size: number; readonly sha256: string }
const contentIdentity = (files: readonly IdentifiedFile[]): string => {
  const data: Json = files.toSorted((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    .map(({ path, size, sha256 }) => ({ path, size, sha256 }))
  return `sha256:${createHash("sha256").update(canonicalJson(data)).digest("hex")}`
}

/** Canonical content identity of the installed package, never an absolute path or mutable version tag. */
export async function packageContent(folder: string): Promise<string> {
  const root = await realpath(folder)
  const files: { readonly path: string; readonly size: number; readonly sha256: string }[] = []
  let total = 0
  const visit = async (relative: string): Promise<void> => {
    const directory = join(root, relative)
    for (const entry of (await readdir(directory, { withFileTypes: true })).toSorted((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      if (entry.name === "node_modules") continue
      const name = relative === "" ? entry.name : `${relative}/${entry.name}`
      if (entry.isDirectory()) await visit(name)
      else {
        if (!entry.isFile()) throw new Error(`owner package has a non-file entry: ${name}`)
        const size = (await stat(join(root, name))).size
        if (files.length >= 4096 || size > 50 * 1024 * 1024 - total) throw new Error("owner package exceeds the identity limit")
        const bytes = await readFile(join(root, name))
        total += bytes.byteLength
        if (bytes.byteLength !== size || total > 50 * 1024 * 1024) throw new Error("owner package changed during identification")
        files.push({ path: name, size: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") })
      }
    }
  }
  await visit("")
  return contentIdentity(files)
}

/** Match a direct project declaration to the installed owner without executing project code. */
export async function verifyProjectOwner(folder: string, name: string, version: string, digest: string): Promise<void> {
  const project = await readJson(join(folder, "package.json"))
  if (project === undefined) throw new Error("project package is unreadable")
  const specs = [project.dependencies, project.devDependencies, project.peerDependencies].flatMap((field) => {
    if (typeof field !== "object" || field === null || Array.isArray(field) || !Object.hasOwn(field, name)) return []
    const [, value]: readonly [string?, unknown?] = Object.entries(field).find(([key]) => key === name) ?? []
    if (typeof value !== "string") throw new Error(`project owner ${name} has an invalid declaration`)
    return [value]
  })
  if (specs.length === 0 || new Set(specs).size !== 1) throw new Error(`project owner ${name} has a missing or conflicting declaration`)
  const spec = specs.at(0)!
  if (validRange(spec) !== null) {
    if ((isVersion(spec) && spec !== version) || !satisfies(version, spec)) throw new Error(`project owner ${name} does not satisfy its declared range`)
    return
  }
  if (!spec.startsWith("file:") || !(spec.endsWith(".tgz") || spec.endsWith(".tar.gz"))) {
    throw new Error(`project owner ${name} has an unsupported declaration`)
  }
  const path = spec.slice("file:".length)
  if (!path || path.includes("\0")) throw new Error(`project owner ${name} has an invalid archive path`)
  const files = await ownerArchiveFiles(resolve(folder, path))
  const identity = contentIdentity([...files].map(([path, bytes]) => ({ path, size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex") })))
  if (identity !== digest) throw new Error(`project owner ${name} archive differs from installed bytes`)
}

/** Capture declared transitive dependency resolution without executing any package code. */
export async function packageClosure(folder: string, name: string): Promise<readonly import("@extension-foundation/core").ManifestContractDependency[]> {
  const root = await realpath(folder)
  const edges: import("@extension-foundation/core").ManifestContractDependency[] = []
  const identities = new Map<string, { readonly version: string; readonly digest: string }>()
  const contents = new Map<string, string>()
  const readEntries = (value: unknown): readonly (readonly [string, string])[] => {
    if (value === undefined) return []
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("owner dependencies are not a package map")
    return Object.entries(value).map(([name, specifier]) => {
      if (typeof specifier !== "string" || validRange(specifier) === null) throw new Error(`owner dependency ${name} has an unsupported range`)
      return [name, specifier] as const
    })
  }
  const optional = (value: unknown, key: string): boolean => {
    if (typeof value !== "object" || value === null || !(key in value)) return false
    const [, entry]: readonly [string?, unknown?] = Object.entries(value).find(([name]) => name === key) ?? []
    return typeof entry === "object" && entry !== null && "optional" in entry && entry.optional === true
  }
  const walk = async (current: string, data: PackageData, path: readonly string[]): Promise<void> => {
    const dependencies = readEntries(data.dependencies), optionals = readEntries(data.optionalDependencies), peers = readEntries(data.peerDependencies)
    const optionalNames = new Set(optionals.map(([name]) => name))
    // npm gives optionalDependencies precedence over a duplicate dependencies entry.
    const effectiveDependencies = dependencies.filter(([name]) => !optionalNames.has(name))
    const required = new Set(effectiveDependencies.map(([name]) => name))
    for (const [peer] of peers) if (!optional(data.peerDependenciesMeta, peer)) required.add(peer)
    const specs = [...effectiveDependencies, ...optionals, ...peers]
    for (const name of [...new Set(specs.map(([dependency]) => dependency))].toSorted()) {
      const next = [...path, name]
      if (next.length > 16 || edges.length >= 256) throw new Error(`owner dependency closure exceeds its limit at ${name}`)
      if (path.includes(name)) throw new Error(`owner dependency cycle at ${name}`)
      const dependency = await installedPackage(current, name)
      if (dependency === undefined) {
        if (required.has(name)) throw new Error(`owner dependency ${name} is not installed`)
        edges.push({ path: next, absent: true })
        continue
      }
      if (dependency.data.name !== name || typeof dependency.data.version !== "string" || !isVersion(dependency.data.version)) {
        throw new Error(`owner dependency ${name} has no exact package identity`)
      }
      const version = dependency.data.version
      if (specs.some(([dependencyName, range]) => dependencyName === name &&
        ((isVersion(range) && range !== version) || !satisfies(version, range)))) {
        throw new Error(`owner dependency ${name} does not satisfy its declared range`)
      }
      const physical = await realpath(dependency.folder)
      const digest = contents.get(physical) ?? await packageContent(physical)
      contents.set(physical, digest)
      const previous = identities.get(name)
      if (previous !== undefined && (previous.version !== dependency.data.version || previous.digest !== digest)) {
        throw new Error(`owner dependency ${name} resolves ambiguously`)
      }
      identities.set(name, { version: dependency.data.version, digest })
      edges.push({ path: next, version: dependency.data.version, digest })
      await walk(physical, dependency.data, next)
    }
  }
  const data = await readJson(join(root, "package.json"))
  if (data === undefined || data.name !== name) throw new Error(`owner package ${name} has no exact identity`)
  await walk(root, data, [name])
  return edges.toSorted((a, b) => {
    const left = JSON.stringify(a.path), right = JSON.stringify(b.path)
    return left < right ? -1 : left > right ? 1 : 0
  })
}
