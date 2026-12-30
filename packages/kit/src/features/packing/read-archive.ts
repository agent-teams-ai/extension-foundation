import { createHash } from "node:crypto"
import { readFile, stat } from "node:fs/promises"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"
import { checkPackageContents, createPackageEntryGate, packageLayout, packageLimits } from "@extension-foundation/core"
import type { Manifest, PackageEntryHeader, PackageStructureCode, Problem } from "@extension-foundation/core"
import { Parser } from "tar"

const unzip = promisify(gunzip)
// Bodies plus bounded tar headers, padding and the last record. Framing stays in the adapter.
const maximumTar = packageLimits.unpackedBytes + packageLimits.entries * 2_048 + 1_048_576

export type ArchiveReading = { readonly manifest: Manifest } | { readonly problems: readonly Problem[] }

const damaged = (file: string, message: string): ArchiveReading =>
  ({ problems: [{ code: "bad-archive", at: file, message, fix: "pack the plugin again with extension-kit pack" }] })

const typeOf = (type: string): PackageEntryHeader["type"] =>
  type === "Directory" ? "directory" : type === "File" || type === "OldFile" ? "file" : "other"

type Entries = { readonly files: ReadonlyMap<string, Uint8Array> } | { readonly code: PackageStructureCode }

const entriesOf = (tar: Uint8Array): Entries => {
  const files = new Map<string, Uint8Array>()
  const gate = createPackageEntryGate()
  const parser = new Parser({ strict: true })
  parser.push(tar)
  parser.end()
  let body: { readonly path: string; readonly chunks: Uint8Array[] } | undefined
  for (let event = parser.next(); event !== undefined && event.type !== "end"; event = parser.next()) {
    if (event.type === "entry") {
      const { path, size } = event.entry
      const type = typeOf(event.entry.type)
      const code = gate({ path, size, type })
      if (code !== undefined) return { code }
      body = type === "file" ? { path: path.slice(packageLayout.root.length + 1), chunks: [] } : undefined
      if (body !== undefined && size === 0) {
        files.set(body.path, new Uint8Array())
        body = undefined
      }
    } else if (event.type === "body") body?.chunks.push(event.data)
    else if (body !== undefined) {
      files.set(body.path, Buffer.concat(body.chunks))
      body = undefined
    }
  }
  return { files }
}

const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex")

/** Bounded package files for comparing an explicit local owner archive to installed bytes. */
export async function ownerArchiveFiles(file: string): Promise<ReadonlyMap<string, Uint8Array>> {
  const info = await stat(file)
  if (!info.isFile() || info.size > packageLimits.archiveBytes) throw new Error("owner archive is not a bounded regular file")
  const archive = await readFile(file)
  if (archive.length !== info.size || archive.length > packageLimits.archiveBytes) throw new Error("owner archive changed while reading")
  const entries = entriesOf(await unzip(archive, { maxOutputLength: maximumTar }))
  if ("code" in entries) throw new Error(`owner archive violates package format (${entries.code})`)
  if ([...entries.files.keys()].some((path) => path.split("/").includes("node_modules"))) throw new Error("owner archive contains bundled dependencies")
  return entries.files
}

/** Reads the same structural package format as the Host, without evaluating plugin code. */
export async function readArchive(file: string): Promise<ArchiveReading> {
  try {
    if ((await stat(file)).size > packageLimits.archiveBytes) return damaged(file, "the file is too large for a plugin")
    const archive = await readFile(file)
    if (archive.length > packageLimits.archiveBytes) return damaged(file, "the file is too large for a plugin")
    const entries = entriesOf(await unzip(archive, { maxOutputLength: maximumTar }))
    if ("code" in entries) return damaged(file, `it violates the package format (${entries.code})`)
    const checked = checkPackageContents(entries.files, sha256)
    if ("contents" in checked) return { manifest: checked.contents.manifest }
    const { code, problems } = checked.refusal
    return problems === undefined ? damaged(file, `it violates the package format (${code})`)
      : { problems: problems.map((entry) => ({ ...entry, at: `${file}${entry.at}` })) }
  } catch (error) {
    return damaged(file, error instanceof Error ? error.message : String(error))
  }
}
