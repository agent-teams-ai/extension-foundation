import type { Manifest, Problem } from "../manifest/index.ts"

/** Structural validity is separate from source, signature and installation policy. */
export type PackageStructureCode =
  | "too-large" | "bad-archive" | "bad-path" | "unlisted-file" | "digest-mismatch"
  | "version-mismatch" | "package-has-code" | "name-mismatch" | "bad-manifest"

/** A decoded header, before the reader collects its body or overwrites any name. */
export interface PackageEntryHeader {
  readonly path: string
  readonly type: "file" | "directory" | "other"
  readonly size: number
}

/** Files are keyed by their portable path below the package root. */
export interface PackageContents {
  readonly digest: string
  readonly manifest: Manifest
  /** Only the manifest's declared payload files, without package metadata. */
  readonly files: ReadonlyMap<string, Uint8Array>
}

export interface PackageRefusal {
  readonly code: PackageStructureCode
  readonly problems?: readonly Problem[]
}

/** Trusted adapter returning lowercase SHA-256 hex for bytes or UTF-8 text. */
export type Sha256 = (data: Uint8Array | string) => string

/** Verified archive-file identity; knowing the tuple grants no access. */
export interface PluginFile {
  readonly packageDigest: string
  readonly path: string
  readonly fileDigest: string
  readonly size: number
}
