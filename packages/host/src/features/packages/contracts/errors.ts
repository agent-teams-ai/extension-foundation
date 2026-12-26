import type { Problem } from "@extension-foundation/core"
import { Data } from "effect"

export type PackageRefusalCode =
  | "not-found" | "offline" | "too-large" | "bad-archive" | "bad-path" | "unlisted-file" | "digest-mismatch"
  | "version-mismatch" | "package-has-code" | "version-required" | "name-mismatch" | "unknown-source"
  | "bad-manifest"

export class PackageRefused extends Data.TaggedError("PackageRefused")<{
  readonly code: PackageRefusalCode
  readonly problems?: readonly Problem[]
}> {}
