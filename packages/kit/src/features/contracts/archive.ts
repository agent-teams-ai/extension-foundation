import { createHash } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"
import { isBadPackagePath, packageLayout, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import { Parser } from "tar"
import { problem } from "../authoring/index.ts"

const unzip = promisify(gunzip)

// Far above a plugin of this kit; a larger file is not read into memory.
const maximumPacked = 32 * 1024 * 1024
const maximumUnpacked = 128 * 1024 * 1024

export type ArchiveReading = { readonly manifest: Manifest } | { readonly problems: readonly Problem[] }

const damaged = (file: string, message: string): ArchiveReading =>
  ({ problems: [problem("bad-archive", file, message, "pack the plugin again with extension-kit pack")] })

const entriesOf = (tar: Uint8Array): ReadonlyMap<string, Uint8Array> => {
  const entries = new Map<string, Uint8Array>()
  const parser = new Parser({ strict: true })
  parser.push(Buffer.from(tar))
  parser.end()
  let path = ""
  let chunks: Uint8Array[] = []
  for (let event = parser.next(); event !== undefined && event.type !== "end"; event = parser.next()) {
    if (event.type === "entry") {
      path = event.entry.type === "File" ? event.entry.path : `${event.entry.type}:${event.entry.path}`
      chunks = []
    } else if (event.type === "body") chunks.push(event.data)
    else entries.set(path, Buffer.concat(chunks))
  }
  return entries
}

/** The files of a package by their path below its root; `undefined` for an entry that a package may not hold. */
const filesOf = (entries: ReadonlyMap<string, Uint8Array>): ReadonlyMap<string, Uint8Array> | undefined => {
  const root = `${packageLayout.root}/`
  const files = new Map<string, Uint8Array>()
  for (const [path, bytes] of entries) {
    const inner = path.slice(root.length)
    if (!path.startsWith(root) || isBadPackagePath(inner)) return undefined
    files.set(inner, bytes)
  }
  return files
}

const digest = (bytes: Uint8Array): string => `sha256:${createHash("sha256").update(bytes).digest("hex")}`

const judged = (file: string, files: ReadonlyMap<string, Uint8Array>): ArchiveReading => {
  const text = files.get(packageLayout.manifest)
  if (text === undefined) return damaged(file, `there is no ${packageLayout.manifest} in it`)
  const reading = readManifest(text)
  if (!reading.ok) return { problems: reading.problems.map((entry) => ({ ...entry, at: `${file}${entry.at}` })) }
  const wrong = reading.manifest.files.find((entry) => {
    const bytes = files.get(entry.path)
    return bytes === undefined || bytes.length !== entry.size || digest(bytes) !== entry.digest
  })
  return wrong === undefined ? { manifest: reading.manifest }
    : damaged(file, `"${wrong.path}" is missing or is not the file that the manifest lists`)
}

/** Reads a plugin package as `check` reads its own: the manifest and the files that it lists. */
export async function readArchive(file: string): Promise<ArchiveReading> {
  try {
    if ((await stat(file)).size > maximumPacked) return damaged(file, "the file is too large for a plugin")
    const tar = await unzip(await readFile(file), { maxOutputLength: maximumUnpacked })
    const files = filesOf(entriesOf(tar))
    return files === undefined ? damaged(file, "it holds an entry that a package may not hold") : judged(file, files)
  } catch (error) {
    return damaged(file, error instanceof Error ? error.message : String(error))
  }
}
