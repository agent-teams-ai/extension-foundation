import type { PackageStructureCode } from "@extension-foundation/core"

/** Why a package is refused. The published error uses the same words. */
export type RefusalCode = PackageStructureCode | "not-found" | "offline" | "version-required" | "unknown-source"
