import { isBadPackagePath, packageLayout } from "@extension-foundation/core"
import type { RefusalCode } from "./codes.ts"
import { packageLimits } from "./limits.ts"

/** The header of one tar entry, before its body is read. */
export interface EntryHeader {
  readonly path: string
  readonly type: "file" | "directory" | "other"
  readonly size: number
}
export type Gate = (header: EntryHeader) => RefusalCode | undefined

const prefix = `${packageLayout.root}/`

// A path of a directory may end with "/", and the root folder itself may be listed.
const pathOf = ({ path, type }: EntryHeader): string | undefined => {
  const name = type === "directory" && path.endsWith("/") ? path.slice(0, -1) : path
  const inside = name.startsWith(prefix) || (type === "directory" && name === packageLayout.root)
  return inside && !isBadPackagePath(name) ? name : undefined
}

/** The folders above a path: `a/b/c` lies in `a` and in `a/b`. */
const foldersOf = (path: string): readonly string[] => {
  const parts = path.split("/")
  return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join("/"))
}

/** Judges the entries of one archive in turn and counts them against the limits. */
export const createEntryGate = (): Gate => {
  const taken = new Set<string>()
  const files = new Set<string>()
  const folders = new Set<string>()
  // Also on a file system that ignores case, no name is both a file and a folder.
  const claim = (path: string, type: EntryHeader["type"]): boolean => {
    const above = foldersOf(path)
    if (taken.has(path) || above.some((folder) => files.has(folder)) || (type === "file" && folders.has(path))) {
      return false
    }
    taken.add(path)
    if (type === "file") {
      files.add(path)
    } else {
      folders.add(path)
    }
    for (const folder of above) {
      folders.add(folder)
    }
    return true
  }
  let entries = 0
  let bytes = 0
  return (header) => {
    entries += 1
    if (entries > packageLimits.entries) {
      return "too-large"
    }
    if (header.type === "other") {
      return "bad-archive"
    }
    const path = pathOf(header)
    if (path === undefined || !claim(path.toLowerCase(), header.type)) {
      return "bad-path"
    }
    if (header.type === "file") {
      bytes += header.size
      if (header.size > packageLimits.fileBytes || bytes > packageLimits.unpackedBytes) {
        return "too-large"
      }
    }
    return
  }
}
