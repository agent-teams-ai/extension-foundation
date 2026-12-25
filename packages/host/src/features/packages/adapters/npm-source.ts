import { createHash } from "node:crypto"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { PackageRefused } from "../contracts/errors.ts"
import type { PackageSource } from "../contracts/source.ts"
import { httpGet } from "./http-get.ts"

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

/** Reads `npm:<name>@<exact version>` from a registry, without credentials. */
export const createNpmSource = ({ registry = defaultRegistry }: { readonly registry?: string } = {}): PackageSource => {
  const base = registry.endsWith("/") ? registry.slice(0, -1) : registry
  const { origin } = new URL(base)
  return Object.freeze({
    name: "npm",
    read: async (reference: string, signal: AbortSignal) => {
      const { name, version } = parsed(reference)
      const found = await httpGet(new URL(`${base}/${name}/${version}`), { origin, signal, accept: "application/json" })
      const { tarball, integrity } = distOf(found)
      return verified(await httpGet(new URL(tarball, `${base}/`), { origin, signal }), integrity)
    },
  })
}
