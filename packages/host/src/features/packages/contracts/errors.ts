import type { PackageStructureCode, Problem } from "@extension-foundation/core"
import { Data } from "effect"
import type { YieldableError } from "effect/Cause"

export type PackageRefusalCode = PackageStructureCode | "not-found" | "offline" | "version-required" | "unknown-source"

export interface PackageRefused extends YieldableError {
  readonly _tag: "PackageRefused"
  readonly code: PackageRefusalCode
  readonly problems?: readonly Problem[]
}
export const PackageRefused = Data.TaggedError("PackageRefused") as unknown as new (args: {
  readonly code: PackageRefusalCode
  readonly problems?: readonly Problem[]
}) => PackageRefused
