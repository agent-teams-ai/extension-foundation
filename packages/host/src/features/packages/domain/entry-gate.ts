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

/** Judges the entries of one archive in turn and counts them against the limits. */
export const createEntryGate = (): Gate => {
  const taken = new Set<string>()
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
    if (path === undefined || taken.has(path.toLowerCase())) {
      return "bad-path"
    }
    taken.add(path.toLowerCase())
    if (header.type === "file") {
      bytes += header.size
      if (header.size > packageLimits.fileBytes || bytes > packageLimits.unpackedBytes) {
        return "too-large"
      }
    }
    return undefined
  }
}
