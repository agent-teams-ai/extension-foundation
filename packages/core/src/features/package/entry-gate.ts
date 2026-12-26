import { isBadPackagePath, packageLayout } from "./format.ts"
import { packageLimits } from "./limits.ts"
import type { PackageEntryHeader, PackageStructureCode } from "./types.ts"

const prefix = `${packageLayout.root}/`

const pathOf = ({ path, type }: PackageEntryHeader): string | undefined => {
  const name = type === "directory" && path.endsWith("/") ? path.slice(0, -1) : path
  const inside = name.startsWith(prefix) || (type === "directory" && name === packageLayout.root)
  return inside && !isBadPackagePath(name) ? name : undefined
}

const foldersOf = (path: string): readonly string[] => {
  const parts = path.split("/")
  return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join("/"))
}

/** One gate per archive. Feed every decoded header before collecting files into a map.
 * A refusal is terminal; the reader must stop and discard the whole candidate. */
export const createPackageEntryGate = (): ((header: PackageEntryHeader) => PackageStructureCode | undefined) => {
  const taken = new Set<string>()
  const files = new Set<string>()
  const folders = new Set<string>()
  const claim = (path: string, type: PackageEntryHeader["type"]): boolean => {
    const above = foldersOf(path)
    if (taken.has(path) || above.some((folder) => files.has(folder)) || (type === "file" && folders.has(path))) return false
    taken.add(path)
    if (type === "file") files.add(path)
    else folders.add(path)
    for (const folder of above) folders.add(folder)
    return true
  }
  let entries = 0
  let bytes = 0
  let refusal: PackageStructureCode | undefined
  const check = (header: PackageEntryHeader): PackageStructureCode | undefined => {
    if (++entries > packageLimits.entries) return "too-large"
    if ((header.type !== "file" && header.type !== "directory") || !Number.isSafeInteger(header.size) || header.size < 0) {
      return "bad-archive"
    }
    const path = pathOf(header)
    if (path === undefined || !claim(path.toLowerCase(), header.type)) return "bad-path"
    if (header.type === "file") {
      bytes += header.size
      if (header.size > packageLimits.fileBytes || bytes > packageLimits.unpackedBytes) return "too-large"
    }
    return
  }
  return (header) => {
    refusal ??= check(header)
    return refusal
  }
}
