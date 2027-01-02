import type { EffectKind, Json, ManifestAction, ManifestNeed, NeedUse } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Cause } from "./running.ts"

export interface Caller {
  readonly plugin: string
  readonly version: string
  readonly contribution: string
}
export interface AccessRequest {
  readonly installationId?: string
  readonly area: string
  readonly target: string
  readonly input: Json
  readonly cause: Cause
  readonly caller?: Caller
  readonly takesPart?: true
}
export type Retry = "after-grant" | "never"
export type Decision =
  | { readonly allowed: true }
  /** `reason` `storage` or `port`: nothing was decided, a port did not answer. */
  | { readonly allowed: false; readonly retry: Retry; readonly reason?: string }
export interface TargetFacts {
  readonly id: string
  readonly kind: "operation" | "event" | "state"
  readonly plugin?: string
  readonly effect: EffectKind
  readonly importance: "ordinary" | "important"
  readonly object?: { readonly type: string; readonly id: readonly string[] }
  readonly readOnly?: true
  readonly needs: readonly { readonly caller: Caller; readonly use: NeedUse }[]
}
export interface ContributionFacts {
  readonly caller: Caller
  readonly action: ManifestAction
  readonly target: string
  readonly uses: readonly NeedUse[]
  readonly needs?: readonly ManifestNeed[]
}
export interface AccessFacts {
  readonly installations: readonly { readonly plugin: string; readonly installationId: string }[]
  readonly targets: readonly TargetFacts[]
  readonly contributions: readonly ContributionFacts[]
}
/** The narrow projection of the Access owner's collection authority input. */
export interface AuthorityRequest {
  readonly area: string; readonly plugin: string; readonly root: string; readonly contribution: string
  readonly installationId: string; readonly subject: AccessRequest["cause"]["subject"]
}
export interface Access {
  /** Fail closed for collection when the product cannot observe rights changes. */
  readonly authority?: (request: AuthorityRequest) => (() => boolean) | undefined
  readonly decide: (request: AccessRequest, authority?: () => boolean) => Effect.Effect<Decision>
  readonly refresh: (area: string, facts: AccessFacts) => Effect.Effect<void>
}
export interface Capabilities {
  readonly list: () => readonly {
    readonly id: string
    readonly effect: EffectKind
    readonly importance?: "ordinary" | "important"
  }[]
}
