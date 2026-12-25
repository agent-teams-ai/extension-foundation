import { readFile, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { PackageRefused } from "../contracts/errors.ts"
import type { PackageSource } from "../contracts/source.ts"
import { packageLimits } from "../domain/limits.ts"

const pathOf = (reference: string): string => {
  try {
    return fileURLToPath(new URL(reference))
  } catch {
    throw new PackageRefused({ code: "not-found" })
  }
}

export const createFileSource = (): PackageSource => Object.freeze({
  name: "file",
  read: async (reference: string, signal: AbortSignal) => {
    const path = pathOf(reference)
    const found = await stat(path).catch(() => undefined)
    if (found?.isFile() !== true) {
      throw new PackageRefused({ code: "not-found" })
    }
    if (found.size > packageLimits.archiveBytes) {
      throw new PackageRefused({ code: "too-large" })
    }
    return await readFile(path, { signal })
  },
})
