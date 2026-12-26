import { promisify } from "node:util"
import { gunzip } from "node:zlib"
import { packageLayout } from "@extension-foundation/core"
import { Parser } from "tar"
import { createEntryGate } from "../domain/entry-gate.ts"
import type { EntryHeader } from "../domain/entry-gate.ts"
import { packageLimits } from "../domain/limits.ts"
import type { Unpack } from "../application/ports/sources.ts"

const decompress = promisify(gunzip)

// The files, their headers and padding, and the padding of the last record.
const tarBytes = packageLimits.unpackedBytes + packageLimits.entries * 2_048 + 1_048_576

const typeOf = (type: string): EntryHeader["type"] => {
  if (type === "Directory") {
    return "directory"
  }
  return type === "File" || type === "OldFile" ? "file" : "other"
}

interface Body {
  readonly path: string
  readonly chunks: Uint8Array[]
}

const collect = (tar: Uint8Array): Awaited<ReturnType<Unpack>> => {
  const parser = new Parser({ strict: true })
  const gate = createEntryGate()
  const files = new Map<string, Uint8Array>()
  let body: Body | undefined
  parser.push(tar)
  parser.end()
  for (let event = parser.next(); event !== undefined && event.type !== "end"; event = parser.next()) {
    if (event.type === "entry") {
      const { path, size } = event.entry
      const type = typeOf(event.entry.type)
      const code = gate({ path, type, size })
      if (code !== undefined) {
        return { code }
      }
      body = type === "file" ? { path: path.slice(packageLayout.root.length + 1), chunks: [] } : undefined
      if (body !== undefined && size === 0) {
        files.set(body.path, new Uint8Array())
        body = undefined
      }
    } else if (event.type === "body") {
      body?.chunks.push(event.data)
    } else if (body !== undefined) {
      files.set(body.path, Buffer.concat(body.chunks))
      body = undefined
    }
  }
  return { files }
}

/** Unpacks into memory only. The size of the decompressed archive is bounded while it is made. */
export const unpackTar: Unpack = async (archive) => {
  let tar: Uint8Array
  try {
    tar = await decompress(archive, { maxOutputLength: tarBytes })
  } catch (error) {
    const large = error instanceof RangeError && "code" in error && error.code === "ERR_BUFFER_TOO_LARGE"
    return { code: large ? "too-large" : "bad-archive" }
  }
  try {
    return collect(tar)
  } catch {
    return { code: "bad-archive" }
  }
}
