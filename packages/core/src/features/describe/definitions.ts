import { isDescribed } from "../contract/index.ts"
import type { Described, OpAllow } from "../contract/index.ts"
import type { EffectKind, Json, ManifestObject, ManifestPlace, NeedUse } from "../manifest/index.ts"

// What the description objects of `contract` hold at run time.
export interface Named extends Described { readonly id: string; readonly renamedFrom?: readonly string[] }
export interface PlaceDefinition extends Named { readonly kind: "place"; readonly place: string; readonly input: unknown; readonly at?: NonNullable<ManifestPlace["at"]> }
export interface ItemDefinition extends Named { readonly kind: "item"; readonly on: string; readonly allow: readonly ("change" | "replace")[] }
export interface OperationDefinition extends Named {
  readonly kind: "operation"; readonly input: unknown; readonly output: unknown; readonly allow: readonly OpAllow[]
  readonly uses: readonly NeedUse[]; readonly of: readonly Described[]; readonly object?: "none" | readonly string[]
  readonly readOnly?: true; readonly long?: true; readonly onWrapError?: "stop"
  readonly raise?: { readonly effect?: "change" | "send" | "run"; readonly importance?: "important" }
}
export interface EventDefinition extends Named { readonly kind: "event"; readonly data: unknown; readonly object?: ManifestObject }
export interface StateDefinition extends Named {
  readonly kind: "state"; readonly key?: unknown; readonly value: unknown; readonly initial: Json
  readonly keep: "always" | "session"; readonly for: "person" | "object" | "everyone"
  readonly object?: ManifestObject; readonly allow: readonly "read"[]
}
export type Definition = PlaceDefinition | ItemDefinition | OperationDefinition | EventDefinition | StateDefinition
/** What a need points to: a capability, an operation, a readable state or the settings of the plugin. */
export interface Needed extends Named {
  readonly input?: unknown; readonly output?: unknown; readonly effect?: EffectKind
  readonly key?: unknown; readonly value?: unknown; readonly object?: unknown; readonly only?: { readonly required?: true }
}
export interface SettingDescriptor extends Described {
  readonly name: string; readonly title: string; readonly for: "person" | "everyone"
  readonly sendTo?: readonly (string | { readonly setting: string })[]; readonly schema?: unknown; readonly default?: Json
}
export const definitionKinds: readonly string[] = ["place", "item", "operation", "event", "state"]

// A readable state describes a state of another plugin, so it is never a definition.
export const isDefinition = (value: unknown): value is Definition =>
  isDescribed(value) && definitionKinds.includes(value.kind) && (value.kind !== "state" || "own" in value)
