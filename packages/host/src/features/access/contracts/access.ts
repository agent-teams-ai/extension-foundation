import type { EffectKind, Json, ManifestAction, ManifestNeed, NeedUse } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"
import type { Caller } from "../../installations/contracts/subject.ts"

export type { Caller } from "../../installations/contracts/subject.ts"

export interface AccessRequest {
  readonly area: string; readonly target: string; readonly input: Json; readonly cause: Cause
  readonly caller?: Caller            // absent: the application itself
  /** Captured by the actual plugin factory, never resolved again from its key. */
  readonly installationId?: string
  readonly takesPart?: true           // caller.contribution takes part in `target` and does not call it
}
/**
 * `objects: "every"` does not mean that nothing is filtered: a "no" for single objects is not in it.
 * Rows of a listing are shown only as `visible` answers.
 */
export type Decision =
  | { readonly allowed: true; readonly limits: readonly Json[]; readonly objects: "every" | readonly ObjectId[] }
  | { readonly allowed: false; readonly retry: "after-grant" | "never"; readonly reason: string }   // reason: diagnostics only, never for a plugin
export interface TargetFacts {
  readonly id: string; readonly kind: "operation" | "event" | "state"; readonly plugin?: string
  readonly effect: EffectKind; readonly importance: "ordinary" | "important"
  readonly object?: { readonly type: string; readonly id: readonly string[] }     // operation: type = its own ID
  readonly readOnly?: true
  readonly needs: readonly { readonly caller: Caller; readonly use: NeedUse }[]   // of the active handler or replacement
}
export interface ContributionFacts { readonly caller: Caller; readonly action: ManifestAction; readonly target: string; readonly uses: readonly NeedUse[]; readonly needs?: readonly ManifestNeed[] }
export interface AccessFacts {
  readonly installations: readonly { readonly plugin: string; readonly installationId: string }[]
  readonly targets: readonly TargetFacts[]; readonly contributions: readonly ContributionFacts[]
}
export interface Flow { readonly target: string; readonly reads: readonly string[]; readonly sends: readonly string[] }
export interface AuthorityRequest {
  readonly area: string; readonly plugin: string; readonly root: string; readonly contribution: string
  readonly installationId: string; readonly subject: AccessRequest["cause"]["subject"]
}
export interface Access {
  /** Fail closed for collection when the product cannot observe rights changes. */
  readonly authority?: (request: AuthorityRequest) => (() => boolean) | undefined
  readonly decide: (request: AccessRequest, authority?: () => boolean) => Effect.Effect<Decision>
  readonly visible: (request: AccessRequest, rows: readonly ObjectId[]) => Effect.Effect<readonly boolean[]>
  readonly refresh: (area: string, facts: AccessFacts) => Effect.Effect<void>
  readonly setFlows: (area: string, flows: ReadonlyMap<string, readonly Flow[]>) => Effect.Effect<void>   // by plugin ID
}
