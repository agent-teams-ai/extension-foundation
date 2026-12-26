import { manifestText, packageDigest, packageLayout, pluginPackageName, readManifest } from "@extension-foundation/core"
import type { Manifest, Problem } from "@extension-foundation/core"
import type { RefusalCode } from "./codes.ts"

/** The files of an unpacked package, by their path below the root folder. */
export type Unpacked = ReadonlyMap<string, Uint8Array>
export interface Contents {
  readonly digest: string
  readonly manifest: Manifest
  readonly files: Unpacked
}
export interface Refusal {
  readonly code: RefusalCode
  readonly problems?: readonly Problem[]
}
/** SHA-256 of bytes or of the UTF-8 form of a text, as 64 hex characters. */
export type Sha256 = (data: Uint8Array | string) => string

const refuse = (code: RefusalCode, problems?: readonly Problem[]): { readonly refusal: Refusal } =>
  ({ refusal: { code, ...(problems === undefined ? {} : { problems }) } })

const extras: ReadonlySet<string> = new Set([
  packageLayout.manifest, packageLayout.packageJson, packageLayout.readme, packageLayout.license,
])

const readPlugin = (files: Unpacked): { readonly manifest: Manifest } | { readonly refusal: Refusal } => {
  const bytes = files.get(packageLayout.manifest)
  if (bytes === undefined) {
    return refuse("bad-manifest")
  }
  const reading = readManifest(bytes)
  if (!reading.ok) {
    return refuse("bad-manifest", reading.problems)
  }
  // A lone surrogate has no canonical form, so such a manifest is not canonical either.
  let canonical: Uint8Array
  try {
    canonical = new TextEncoder().encode(manifestText(reading.manifest))
  } catch {
    return refuse("bad-manifest")
  }
  const same = canonical.length === bytes.length && canonical.every((byte, index) => byte === bytes.at(index))
  return same ? { manifest: reading.manifest } : refuse("bad-manifest")
}

const listedFiles = (manifest: Manifest, files: Unpacked, sha256: Sha256): Unpacked | RefusalCode => {
  const listed = new Set(manifest.files.map((file) => file.path))
  if ([...files.keys()].some((path) => !extras.has(path) && !listed.has(path))) {
    return "unlisted-file"
  }
  const checked = new Map<string, Uint8Array>()
  for (const { path, digest, size } of manifest.files) {
    const bytes = files.get(path)
    if (bytes === undefined || bytes.length !== size || `sha256:${sha256(bytes)}` !== digest) {
      return "digest-mismatch"
    }
    checked.set(path, bytes)
  }
  return checked
}

const codeKeys = [
  "scripts", "dependencies", "optionalDependencies", "peerDependencies", "bundleDependencies",
  "bundledDependencies", "bin",
]

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const parsed = (bytes: Uint8Array): unknown => {
  try {
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
    return value
  } catch {
    return undefined
  }
}

const packageJsonCode = (bytes: Uint8Array | undefined, manifest: Manifest): RefusalCode | undefined => {
  const description = bytes === undefined ? undefined : parsed(bytes)
  if (!isRecord(description)) {
    return "bad-archive"
  }
  if (codeKeys.some((key) => Object.hasOwn(description, key))) {
    return "package-has-code"
  }
  if (description.name !== pluginPackageName(manifest.id)) {
    return "name-mismatch"
  }
  return description.version === manifest.version ? undefined : "version-mismatch"
}

export const checkContents = (
  files: Unpacked,
  sha256: Sha256,
): { readonly contents: Contents } | { readonly refusal: Refusal } => {
  const plugin = readPlugin(files)
  if (!("manifest" in plugin)) {
    return plugin
  }
  const { manifest } = plugin
  const listed = listedFiles(manifest, files, sha256)
  if (typeof listed === "string") {
    return refuse(listed)
  }
  const code = packageJsonCode(files.get(packageLayout.packageJson), manifest)
  return code === undefined
    ? { contents: { digest: packageDigest(manifest, sha256), manifest, files: listed } }
    : refuse(code)
}
