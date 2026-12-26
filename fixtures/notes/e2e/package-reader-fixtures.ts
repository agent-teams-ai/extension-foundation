import { createHash } from "node:crypto"
import { gzipSync } from "node:zlib"
import { canonicalJson } from "@extension-foundation/core"
import type { Json, Manifest } from "@extension-foundation/core"
import { Header, Pax } from "tar"

// Inert test archive construction; expected admission outcomes are stated independently in the corpus.
export const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex")

export interface Entry {
  readonly path: string
  readonly bytes?: Uint8Array
  readonly type?: "File" | "OldFile" | "Directory" | "SymbolicLink" | "Link"
}

/** Writes a tar entry as tools do, without any check, so that a test can build a hostile archive. */
const block = ({ path, bytes = new Uint8Array(), type = "File" }: Entry): readonly Uint8Array[] => {
  const header = new Header({
    path, mode: 0o644, uid: 0, gid: 0, size: bytes.length, mtime: new Date(0), type,
    ...(type === "SymbolicLink" || type === "Link" ? { linkpath: "package/a" } : {}),
  })
  const head = new Uint8Array(512)
  header.encode(head)
  const long = header.needPax ? [new Pax({ path }).encode()] : []
  const padding = new Uint8Array((512 - (bytes.length % 512)) % 512)
  return [...long, head, bytes, padding]
}

export const tarball = (entries: readonly Entry[]): Uint8Array =>
  gzipSync(Buffer.concat([...entries.flatMap(block), new Uint8Array(1024)]))

export const logic = encode("export const run = () => 1\n")

export const manifestFor = (files: Readonly<Record<string, Uint8Array>>, extra: Partial<Manifest> = {}): Manifest => ({
  format: 1,
  id: "acme/projects",
  version: "1.0.0",
  title: "Projects",
  builtWith: "0.2.0",
  contributes: [],
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: Object.entries(files).map(([path, bytes]) => ({
    path, digest: `sha256:${sha256(bytes)}`, size: bytes.length, purpose: "logic" as const,
  })),
  ...extra,
})

export const manifestText = (manifest: Manifest): string => {
  const data: Json = JSON.parse(JSON.stringify(manifest))
  return canonicalJson(data)
}

export interface PackageParts {
  readonly files?: Readonly<Record<string, Uint8Array>>
  readonly manifest?: Partial<Manifest>
  /** `package.json` as written, a partial object merged into the right one. */
  readonly packageJson?: Readonly<Record<string, unknown>>
  readonly extra?: readonly Entry[]
  readonly pluginJson?: string
}

export const packageEntries = (parts: PackageParts = {}): readonly Entry[] => {
  const files = parts.files ?? { "logic/main.js": logic }
  const manifest = manifestFor(files, parts.manifest)
  const packageJson = { name: `@${manifest.id}`, version: manifest.version, ...parts.packageJson }
  return [
    { path: "package/package.json", bytes: encode(JSON.stringify(packageJson)) },
    { path: "package/plugin.json", bytes: encode(parts.pluginJson ?? manifestText(manifest)) },
    ...Object.entries(files).map(([path, bytes]) => ({ path: `package/${path}`, bytes })),
    ...(parts.extra ?? []),
  ]
}

export const packageBytes = (parts: PackageParts = {}): Uint8Array => tarball(packageEntries(parts))
