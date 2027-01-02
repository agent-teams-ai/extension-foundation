import type { Json, JsonSchema, ManifestAction, ManifestNeed, NeedUse, EffectKind } from "@extension-foundation/core"
import type { Subject } from "../../domain/covers.ts"
import type { Pairs } from "../../domain/judge.ts"
import type { ObjectId, ObjectSpec } from "../../domain/objects.ts"

export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
export interface Cause {
  readonly activity: string
  readonly root: string
  readonly subject: Subject
  readonly open?: readonly ObjectId[]
}
export interface AccessRequest {
  readonly area: string
  readonly target: string
  readonly input: Json
  readonly cause: Cause
  readonly caller?: Caller
  readonly installationId?: string
  readonly takesPart?: true
}
export type Decision =
  | { readonly allowed: true; readonly limits: readonly Json[]; readonly objects: "every" | readonly ObjectId[] }
  | { readonly allowed: false; readonly retry: "after-grant" | "never"; readonly reason: string }
export interface TargetFacts {
  readonly id: string
  readonly kind: "operation" | "event" | "state"
  readonly plugin?: string
  readonly effect: EffectKind
  readonly importance: "ordinary" | "important"
  readonly object?: ObjectSpec
  readonly readOnly?: true
  /** Absent: what the input is made of is not known. */
  readonly input?: JsonSchema
  readonly needs: readonly { readonly caller: Caller; readonly use: NeedUse }[]
}
export interface AccessFacts {
  readonly installations: readonly { readonly plugin: string; readonly installationId: string }[]
  readonly targets: readonly TargetFacts[]
  readonly contributions: readonly {
    readonly caller: Caller
    readonly action: ManifestAction
    readonly target: string
    readonly uses: readonly NeedUse[]
    readonly needs?: readonly ManifestNeed[]
  }[]
}
export type Flows = ReadonlyMap<string, readonly (Pairs & { readonly target: string })[]>
