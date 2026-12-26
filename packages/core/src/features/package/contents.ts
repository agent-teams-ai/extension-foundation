import { readManifest } from "../manifest/index.ts"
import type { Manifest, Problem } from "../manifest/index.ts"
import { manifestText, packageDigest } from "./digest.ts"
import { packageLayout, pluginPackageName } from "./format.ts"
import type { PackageContents, PackageRefusal, PackageStructureCode, Sha256 } from "./types.ts"

// Runtime web standards, typed narrowly so core needs neither page nor Node ambient types.
declare const TextEncoder: new () => { encode(text: string): Uint8Array }
declare const TextDecoder: new (label: "utf-8", options: { fatal: true }) => { decode(bytes: Uint8Array): string }

const refuse = (code: PackageStructureCode, problems?: readonly Problem[]): { readonly refusal: PackageRefusal } =>
  ({ refusal: { code, ...(problems === undefined ? {} : { problems }) } })

const extras: ReadonlySet<string> = new Set([
  packageLayout.manifest, packageLayout.packageJson, packageLayout.readme, packageLayout.license,
])

const readPlugin = (files: ReadonlyMap<string, Uint8Array>): { readonly manifest: Manifest } | { readonly refusal: PackageRefusal } => {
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

const listedFiles = (manifest: Manifest, files: ReadonlyMap<string, Uint8Array>, sha256: Sha256): ReadonlyMap<string, Uint8Array> | PackageStructureCode => {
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

const packageJsonCode = (bytes: Uint8Array | undefined, manifest: Manifest): PackageStructureCode | undefined => {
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

/** Checks a complete inventory after every archive header passed createPackageEntryGate.
 * IO, decompression, hashing and source authority remain with the caller. */
export const checkPackageContents = (
  files: ReadonlyMap<string, Uint8Array>,
  sha256: (data: Uint8Array | string) => string,
): { readonly contents: PackageContents } | { readonly refusal: { readonly code: PackageStructureCode; readonly problems?: readonly Problem[] } } => {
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
