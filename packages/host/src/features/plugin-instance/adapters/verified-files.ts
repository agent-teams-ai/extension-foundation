import { createHash } from "node:crypto"
import { isBadPackagePath, packageDigest } from "@extension-foundation/core"
import type { PackageContents } from "@extension-foundation/core"
import { PluginFileUnavailable } from "../contracts/files.ts"
import type { PluginFile } from "../contracts/files.ts"

/** S9's per-resource limit, in the same binary units as the package limits. */
export const pluginResourceLimit = 5 * 1024 * 1024
const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex")
const typedArrayPrototype = Object.getPrototypeOf(Uint8Array.prototype) as object
const intrinsicLength = Object.getOwnPropertyDescriptor(typedArrayPrototype, "length")
const intrinsicTag = Object.getOwnPropertyDescriptor(typedArrayPrototype, Symbol.toStringTag)
const intrinsicSet = Object.getOwnPropertyDescriptor(typedArrayPrototype, "set")

/** Copy and authenticate the complete inventory synchronously, before yielding to I/O. */
export function snapshotPackage(input: PackageContents): PackageContents {
  const manifest = structuredClone(input.manifest)
  if (packageDigest(manifest, sha256) !== input.digest || input.files.size !== manifest.files.length) {
    throw new PluginFileUnavailable()
  }
  const files = new Map<string, Uint8Array>()
  for (const file of manifest.files) {
    const source = input.files.get(file.path)
    if (isBadPackagePath(file.path) || files.has(file.path) || source === undefined) {throw new PluginFileUnavailable()}
    const bytes = Uint8Array.from(source)
    if (bytes.length !== file.size || `sha256:${sha256(bytes)}` !== file.digest) {throw new PluginFileUnavailable()}
    files.set(file.path, bytes)
  }
  return { digest: input.digest, manifest, files }
}

export function validateResourceTuple(file: PluginFile, signal: AbortSignal): void {
  if (signal.aborted) {throw signal.reason}
  if (!/^sha256:[0-9a-f]{64}$/u.test(file.packageDigest) || !/^sha256:[0-9a-f]{64}$/u.test(file.fileDigest) ||
      isBadPackagePath(file.path) || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > pluginResourceLimit) {
    throw new PluginFileUnavailable()
  }
}

/** Always returns a detached copy; no importer or pathname lookup is involved. */
export function verifiedResource(file: PluginFile, bytes: Uint8Array | undefined, signal: AbortSignal): Uint8Array {
  validateResourceTuple(file, signal)
  if (bytes === undefined || intrinsicLength?.get === undefined || intrinsicTag?.get === undefined || intrinsicSet?.value === undefined) {throw new PluginFileUnavailable()}
  let detached: Uint8Array
  try {
    if (intrinsicTag.get.call(bytes) !== "Uint8Array" || intrinsicLength.get.call(bytes) !== file.size) {
      throw new PluginFileUnavailable()
    }
    detached = new Uint8Array(file.size)
    ;(intrinsicSet.value as Uint8Array["set"]).call(detached, bytes)
  } catch { throw new PluginFileUnavailable() }
  if (detached.length !== file.size || `sha256:${sha256(detached)}` !== file.fileDigest) {throw new PluginFileUnavailable()}
  if (signal.aborted) {throw signal.reason}
  return detached
}
