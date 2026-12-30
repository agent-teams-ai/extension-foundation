export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }
export type JsonSchema = { readonly [key: string]: Json }
export type EffectKind = "read" | "change" | "send" | "run"
export type ManifestAction = "add" | "change" | "collect" | "check" | "wrap" | "replace" | "observe" | "handle"
export interface Manifest {
  readonly format: 1
  readonly id: string                       // "acme/projects"
  readonly version: string                  // exact semver
  readonly title: string
  readonly icon?: string
  readonly publisher?: string
  readonly builtWith: string                // exact version of @extension-foundation/core
  readonly contributes: readonly ManifestContribution[]
  readonly needs: readonly ManifestNeed[]
  readonly opens: ManifestOpens
  readonly requires: readonly { readonly plugin: string; readonly range: string; readonly contributions: readonly string[]; readonly optional: boolean }[]
  readonly state: readonly ManifestState[]
  readonly settings: readonly ManifestSetting[]
  readonly publicSettings?: { readonly format: 1; readonly fields: readonly ManifestPublicSetting[] }
  readonly environment: readonly string[]
  readonly files: readonly { readonly path: string; readonly digest: string; readonly size: number; readonly purpose: "logic" | "view" | "style" | "asset" }[]
  readonly critical?: readonly string[]
}
export interface ManifestContribution {
  readonly id: string                       // full: "carol/rules/title"
  readonly action: ManifestAction
  readonly target: string                   // full ID of a place, item, operation or event; "host/schedule", "host/commands"
  readonly fields: { readonly [name: string]: Json }
  readonly uses: readonly NeedUse[]
  readonly file?: string
  readonly views?: readonly ManifestView[]
  readonly input?: { readonly [field: string]: string }
}
export interface ManifestView {
  readonly components?: readonly string[]        // declared special components, sorted; omitted when empty
  readonly web: string
  readonly shared?: string                  // only for a default component
  readonly style?: string
  readonly styles: "shared" | "own" | "frame"
  readonly react?: string                   // only with `shared`
  readonly html: boolean
}
export interface NeedUse {
  readonly id: string
  readonly on?: { readonly [part: string]: string | { readonly setting: string } } | "every"
  readonly optional?: true
  readonly why?: string
  readonly only?: Json
}
export interface ManifestNeed { readonly id: string; readonly contract: string; readonly optional?: true }   // limits and reasons stay in `uses`
export interface Named { readonly id: string; readonly renamedFrom?: readonly string[] }
export interface ManifestObject { readonly type?: string; readonly id: readonly string[]; readonly revision?: string }
export interface ManifestOpens { readonly places: readonly ManifestPlace[]; readonly items: readonly ManifestItem[]; readonly operations: readonly ManifestOperation[]; readonly events: readonly ManifestEvent[] }
/** A definition that a contract package exports under the name that the author gave it. */
export interface Opened extends Named { readonly exportName: string }
export interface ManifestPlace extends Opened { readonly kind: string; readonly input: JsonSchema; readonly at?: readonly ("before" | "after" | "around" | "instead")[] }   // at: only for kind "spot"
/** `kind`, `input` and `at` copy the place, which may belong to another plugin. */
export interface ManifestItem extends Opened { readonly place: string; readonly kind: string; readonly input: JsonSchema; readonly at?: ManifestPlace["at"]; readonly allow: readonly ("change" | "replace")[] }
/** Frozen public owner reference for reconstructing an opened operation's typed uses. */
export interface ManifestContractReference {
  readonly id: string
  readonly kind: "operation" | "capability" | "state"
  readonly package: string
  readonly version: string
  readonly entry: string
  readonly path: readonly string[]
  readonly digest: string
  readonly closure: readonly ManifestContractDependency[]
}
/** An opened operation of the same plugin; the manifest already records its public export. */
export type ManifestLocalContractReference =
  | { readonly id: string; readonly kind: "operation"; readonly local: true }
  | { readonly id: "host/settings"; readonly kind: "settings"; readonly local: true }
export type ManifestContractEntry = ManifestContractReference | ManifestLocalContractReference
/** A resolved dependency edge, or an optional dependency proved absent, in an owner package tree. */
export interface ManifestContractDependency {
  readonly path: readonly string[]
  readonly version?: string
  readonly digest?: string
  readonly absent?: true
}
export interface ManifestOperation extends Opened {
  readonly input: JsonSchema; readonly output: JsonSchema
  readonly allow: readonly ("handle" | "collect" | "check" | "wrap" | "observe" | "replace")[]
  readonly uses: readonly NeedUse[]
  readonly contractReferences?: { readonly format: 1; readonly entries: readonly ManifestContractEntry[] }
  readonly object?: "none" | readonly string[]   // fields of the input in the author's order, at least one
  readonly readOnly?: true; readonly long?: true
  readonly raise?: { readonly effect?: "change" | "send" | "run"; readonly importance?: "important" }
  readonly onWrapError?: "stop"
}
export interface ManifestEvent extends Opened { readonly data: JsonSchema; readonly object?: ManifestObject }
export interface ManifestState extends Named {
  readonly exportName?: string   // present exactly when `allow` has "read"
  readonly key?: JsonSchema; readonly value: JsonSchema; readonly initial: Json
  readonly keep: "always" | "session"; readonly for: "person" | "object" | "everyone"
  readonly object?: ManifestObject; readonly allow: readonly "read"[]
  readonly steps?: readonly { readonly name: string; readonly file: string; readonly oneWay?: true }[]   // in the order to run them; oneWay: there is no way back
}
export type ManifestPublicSetting =
  | { readonly kind: "secret"; readonly name: string }
  | { readonly kind: "value"; readonly name: string; readonly schema: JsonSchema }
export type ManifestSetting =
  | { readonly kind: "secret"; readonly name: string; readonly title: string; readonly sendTo: readonly (string | { readonly setting: string })[]; readonly for: "person" | "everyone" }
  | { readonly kind: "value"; readonly name: string; readonly title: string; readonly schema: JsonSchema; readonly default: Json; readonly for: "person" | "everyone" }
export interface Problem { readonly code: string; readonly at: string; readonly message: string; readonly fix: string }   // not a part of the manifest; used by A1 and A2
