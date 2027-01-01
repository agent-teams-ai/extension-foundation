import type { Json, ManifestSetting } from "@extension-foundation/core"
import type { Loaded } from "./records.ts"

/** Conditional owner read-set, not the transport form or a grant. */
export interface ReadBasis {
  readonly installation: { readonly id: string; readonly revision: number }
  readonly owner: { readonly key: string; readonly revision: Loaded["revision"] }
  readonly dependencies: ReadonlyMap<string, Loaded["revision"]>
}

export interface OwnerReview {
  readonly basis: ReadBasis
  readonly values: ReadonlyMap<string, Json>
  readonly origins: ReadonlyMap<string, readonly string[]>
}

export type OwnerScope = ManifestSetting["for"]
