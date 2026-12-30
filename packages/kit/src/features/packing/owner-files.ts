import { createHash } from "node:crypto"
import { readdir, readFile, realpath, stat } from "node:fs/promises"
import { dirname, join } from "node:path"
import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"

export interface PackageData {
  readonly name?: unknown; readonly version?: unknown; readonly displayName?: unknown; readonly plugin?: unknown
  readonly dependencies?: unknown; readonly devDependencies?: unknown; readonly peerDependencies?: unknown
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
  const data: Json = files.map(({ path, size, sha256 }) => ({ path, size, sha256 }))
  return `sha256:${createHash("sha256").update(canonicalJson(data)).digest("hex")}`
}
