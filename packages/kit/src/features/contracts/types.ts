import type { EffectKind, Json, JsonSchema, Problem } from "@extension-foundation/core"
import type { Answer } from "../authoring/index.ts"

export const describedKinds = ["place", "item", "operation", "event", "state", "capability", "component"] as const
export type DescribedKind = (typeof describedKinds)[number]

/** One definition that a package exports. */
export interface Described {
  readonly id: string
  readonly kind: DescribedKind
  readonly package: string
  /** The name of the export, with a dot for one level inside an exported object. */
  readonly export: string
  readonly input?: JsonSchema
  readonly output?: JsonSchema
  readonly effect?: EffectKind
  readonly object?: Json
  readonly only?: Json
  readonly allow?: readonly string[]
  readonly placeKind?: string
  /** The fields that the kind of the place takes. */
  readonly fields?: readonly string[]
  readonly example: string
}

/** What the sandbox says about one definition; the path keeps the names that are imported. */
export type Found = Omit<Described, "package" | "example" | "export"> & { readonly path: readonly string[] }

export interface Report {
  readonly effects: readonly string[]
  readonly problems: readonly Problem[]
  readonly found: readonly Found[]
  /** More was found than is in `found`. */
  readonly cut: boolean
}

export interface DescribeAnswer extends Answer { readonly described: readonly Described[] }

export interface UseAnswer extends Answer {
  readonly name?: string
  /** What `package.json` holds for the dependency. */
  readonly version?: string
  readonly replaced?: { readonly from: string; readonly to: string }
  /** The contract package that was written from an archive. */
  readonly file?: string
  readonly next?: string
}
