import { constants } from "node:fs"
import { link, lstat, mkdir, mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, join, relative } from "node:path"
import { isPluginId, isVersion } from "@extension-foundation/core"

export class OutputConflict extends Error {
  readonly code = "output-conflict"
  readonly path: string
  constructor(path: string, message: string) { super(message); this.path = path }
}

/** Separate identities, Windows device names and case-sensitive version suffixes on every supported filesystem. */
export const artifactDirectory = (id: string, version: string): string => {
  if (!isPluginId(id) || !isVersion(version)) throw new Error("invalid artifact identity")
  const [owner, plugin] = id.split("/")
  const encoded = version.replace(/[A-Z+]|[.]$/gu, (value) => `_${value.charCodeAt(0).toString(16)}`)
  return `owner-${owner}/plugin-${plugin}/v-${encoded}`
}

/** Walk only ordinary directories beneath an explicitly selected root. This is not a hostile-process sandbox. */
export async function outputDirectory(root: string, relative: string): Promise<string> {
  await mkdir(root, { recursive: true })
  let current = await realpath(root)
  for (const segment of relative.split("/")) {
    if (segment === "" || segment === "." || segment === ".." || segment.includes("\\")) {
      throw new OutputConflict(relative, "invalid output path")
    }
    current = join(current, segment)
    await mkdir(current).catch((error: unknown) => { if (!hasCode(error, "EEXIST")) throw error })
    const entry = await lstat(current)
    if (!entry.isDirectory() || entry.isSymbolicLink()) throw new OutputConflict(current, "output directory is a link or not a directory")
  }
  return current
}

export const hasCode = (error: unknown, code: string): boolean =>
  error instanceof Error && "code" in error && error.code === code

/** Read-side counterpart: check every existing parent without creating directories. */
export async function regularPath(root: string, path: string): Promise<void> {
  const child = relative(root, path)
  if (isAbsolute(child) || child.split(/[\\/]/u).some((segment) => segment === ".." || segment === "")) {
    throw new OutputConflict(path, "file is outside its selected root")
  }
  let current = root
  for (const segment of child.split(/[\\/]/u).slice(0, -1)) {
    current = join(current, segment)
    const info = await lstat(current)
    if (!info.isDirectory() || info.isSymbolicLink()) throw new OutputConflict(current, "file parent is a link or not a directory")
  }
}

/** Never follow a symlink or allocate an unbounded existing file during a byte comparison. */
export async function regularBytes(path: string, maximum: number): Promise<Buffer> {
  const entry = await lstat(path)
  if (!entry.isFile() || entry.isSymbolicLink() || entry.size > maximum) {
    throw new OutputConflict(path, "not a bounded regular file")
  }
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.size > maximum) throw new OutputConflict(path, "not a bounded regular file")
    const bytes = Buffer.alloc(maximum + 1)
    let size = 0
    while (size < bytes.length) {
      const { bytesRead } = await handle.read(bytes, size, bytes.length - size, size)
      if (bytesRead === 0) break
      size += bytesRead
    }
    if (size > maximum) throw new OutputConflict(path, "file exceeds its size limit")
    return bytes.subarray(0, size)
  } finally { await handle.close() }
}

/** Link a complete private staging file into place, without replacing even a concurrent winner. */
export async function publishFile(path: string, bytes: Uint8Array, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted()
  const temporary = await mkdtemp(join(dirname(path), ".kit-output-"))
  try {
    const staged = join(temporary, "artifact")
    await writeFile(staged, bytes, { flag: "wx" })
    signal?.throwIfAborted()
    try { await link(staged, path) } catch (error) {
      if (!hasCode(error, "EEXIST")) throw error
      let same = false
      try { same = (await regularBytes(path, bytes.length)).equals(bytes) } catch { /* A link or oversized file is a conflict. */ }
      if (!same) throw new OutputConflict(path, "different bytes already exist at this artifact identity")
    }
  } finally { await rm(temporary, { recursive: true, force: true }) }
}
