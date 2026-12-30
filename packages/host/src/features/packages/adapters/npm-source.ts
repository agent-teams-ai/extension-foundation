import { createHash } from "node:crypto"
import { packageLayout } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { PackageRefused } from "../contracts/errors.ts"
import type { PackageSource } from "../contracts/source.ts"
import { npmVersions } from "./npm-versions.ts"
import { httpGet } from "./http-get.ts"
import { unpackTar } from "./unpack-tar.ts"

const defaultRegistry = "https://registry.npmjs.org"
const packageName = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/u
const exactVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const metadata = Type.Object({
  dist: Type.Object({ tarball: Type.String(), integrity: Type.Optional(Type.String()) }),
})

const parsed = (reference: string): { readonly name: string; readonly version: string } => {
  const spec = reference.slice(reference.indexOf(":") + 1)
  const at = spec.lastIndexOf("@")
  const name = at > 0 ? spec.slice(0, at) : spec
  const version = at > 0 ? spec.slice(at + 1) : ""
  if (!packageName.test(name)) {
    throw new PackageRefused({ code: "not-found" })
  }
  if (!exactVersion.test(version)) {
    throw new PackageRefused({ code: "version-required" })
  }
  return { name, version }
}

const distOf = (bytes: Uint8Array): { readonly tarball: string; readonly integrity?: string } => {
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new PackageRefused({ code: "offline" })
  }
  if (!Value.Check(metadata, value)) {
    throw new PackageRefused({ code: "offline" })
  }
  return value.dist
}

/** `dist.integrity` may list several hashes; only sha512 counts, and it is required. */
const verified = (archive: Uint8Array, integrity: string | undefined): Uint8Array => {
  const expected = `sha512-${createHash("sha512").update(archive).digest("base64")}`
  if (!(integrity ?? "").split(/\s+/u).includes(expected)) {
    throw new PackageRefused({ code: "digest-mismatch" })
  }
  return archive
}

const description = Type.Object({ name: Type.String(), version: Type.String() })

/**
 * A registry may answer with the archive of another package. An archive that cannot be read here is left
 * to the checks of every source, which refuse it.
 */
const requested = async (archive: Uint8Array, name: string, version: string): Promise<Uint8Array> => {
  const unpacked = await unpackTar(archive)
  const bytes = "files" in unpacked ? unpacked.files.get(packageLayout.packageJson) : undefined
  if (bytes === undefined) {
    return archive
  }
  let found: unknown
  try {
    found = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return archive
  }
  if (!Value.Check(description, found)) {
    return archive
  }
  if (found.name !== name) {
    throw new PackageRefused({ code: "name-mismatch" })
  }
  if (found.version !== version) {
    throw new PackageRefused({ code: "version-mismatch" })
  }
  return archive
}

/** Reads `npm:<name>@<exact version>` from a registry, without credentials. */
export const createNpmSource = ({ registry = defaultRegistry }: { readonly registry?: string } = {}): PackageSource => {
  const base = registry.endsWith("/") ? registry.slice(0, -1) : registry
  const { origin } = new URL(base)
  return Object.freeze({
    name: "npm",
    versionKey: (reference: string) => parsed(reference).name,
    versions: async (reference: string, signal: AbortSignal) => {
      const { name } = parsed(reference)
      return npmVersions(await httpGet(new URL(`${base}/${name}`), {
        origin, signal, accept: "application/json", maximum: 10 * 1024 * 1024,
      }), name)
    },
    read: async (reference: string, signal: AbortSignal) => {
      const { name, version } = parsed(reference)
      const found = await httpGet(new URL(`${base}/${name}/${version}`), { origin, signal, accept: "application/json" })
      const { tarball, integrity } = distOf(found)
      const archive = verified(await httpGet(new URL(tarball, `${base}/`), { origin, signal }), integrity)
      return requested(archive, name, version)
    },
  })
}
