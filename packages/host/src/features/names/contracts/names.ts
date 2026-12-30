import type { Manifest } from "@extension-foundation/core"

export interface NeedProblem {
  readonly code: "need-without-object" | "open-capability" | "bad-limit" | "bad-on" | "read-only" | "name-taken" | "incompatible-target"
  readonly at: string
  readonly need: string
}
export interface Names {
  readonly current: (manifests: readonly Manifest[]) => { readonly manifests: readonly Manifest[]; readonly rename: (id: string) => string }
  /** `manifest` and `active`: all with current names. */
  readonly check: (area: string, manifest: Manifest, active: readonly Manifest[]) => readonly NeedProblem[]
}
