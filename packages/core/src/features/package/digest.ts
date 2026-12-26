import { canonicalJson } from "../manifest/index.ts"
import type { Json, Manifest } from "../manifest/index.ts"

/** The bytes of `plugin.json`, as text: the canonical JSON of the manifest. */
export const manifestText = (manifest: Manifest): string => {
  const data: Json = JSON.parse(JSON.stringify(manifest))
  return canonicalJson(data)
}

/** The digest of a package: its manifest, which lists the digest and size of every file. */
export function packageDigest(manifest: Manifest, sha256: (text: string) => string): string {
  return `sha256:${sha256(manifestText(manifest))}`
}
