import type { PackageStructureCode, Problem } from "@extension-foundation/core"
import { Data } from "effect"

export type PackageRefusalCode = PackageStructureCode | "not-found" | "offline" | "version-required" | "unknown-source"

export class PackageRefused extends Data.TaggedError("PackageRefused")<{
  readonly code: PackageRefusalCode
  readonly problems?: readonly Problem[]
}> {}
