import { promisify } from "node:util"
import { gzip } from "node:zlib"
import { manifestText, packageLayout, pluginPackageName } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { Header, Pax } from "tar"
import { generateContract } from "./contract.ts"

const compress = promisify(gzip)

export interface PackArchiveInput {
  readonly manifest: Manifest
  /** The files of the manifest by their path below the package root. */
  readonly files: ReadonlyMap<string, Uint8Array>
  readonly readme?: string
  readonly license?: string
}

const record = 512

/** One file as tar blocks, with no owner and no time, so that equal input gives equal bytes. */
const blocks = (path: string, bytes: Uint8Array): readonly Uint8Array[] => {
  const header = new Header({ path, mode: 0o644, uid: 0, gid: 0, size: bytes.length, mtime: new Date(0), type: "File" })
  const head = new Uint8Array(record)
  header.encode(head)
  // A path that the old header cannot hold comes before it in a PAX header.
  const long = header.needPax ? [new Pax({ path }).encode()] : []
  const padding = new Uint8Array((record - (bytes.length % record)) % record)
  return [...long, head, bytes, padding]
}

const entries = ({ manifest, files, readme, license }: PackArchiveInput): readonly (readonly [string, Uint8Array])[] => {
  const text = (value: string): Uint8Array => new TextEncoder().encode(value)
  const description = JSON.stringify({ name: pluginPackageName(manifest.id), version: manifest.version })
  const named: (readonly [string, Uint8Array])[] = [
    [packageLayout.manifest, text(manifestText(manifest))],
    [packageLayout.packageJson, text(description)],
    ...(readme === undefined ? [] : [[packageLayout.readme, text(readme)] as const]),
    ...(license === undefined ? [] : [[packageLayout.license, text(license)] as const]),
    ...files,
  ]
  return named.toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
}

const tarball = async (named: readonly (readonly [string, Uint8Array])[]): Promise<Uint8Array> => {
  const written = named.flatMap(([path, bytes]) => blocks(`${packageLayout.root}/${path}`, bytes))
  // Two empty records end a tar archive.
  return await compress(Buffer.concat([...written, new Uint8Array(2 * record)]))
}

/** The contract package of a plugin as an npm tarball. */
export async function packContract(manifest: Manifest): Promise<Uint8Array> {
  return await tarball([...generateContract(manifest)].toSorted(([left], [right]) => (left < right ? -1 : 1)))
}

/** The package as an npm tarball. It does not check the files against the manifest; reading the package does. */
export async function packArchive(input: PackArchiveInput): Promise<Uint8Array> {
  return await tarball(entries(input))
}
