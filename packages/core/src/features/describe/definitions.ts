import { isDescribed } from "../contract/index.ts"
import type { Described, Load, OpAllow } from "../contract/index.ts"
import { isExportName } from "../manifest/index.ts"
import type { EffectKind, Json, ManifestObject, ManifestPlace, NeedUse } from "../manifest/index.ts"
import type { ProblemCode } from "./problems.ts"

// What the description objects of `contract` hold at run time.
export interface Named extends Described { readonly id: string; readonly renamedFrom?: readonly string[] }
export interface PlaceDefinition extends Named { readonly kind: "place"; readonly place: string; readonly input: unknown; readonly at?: NonNullable<ManifestPlace["at"]> }
export interface ItemDefinition extends Named { readonly kind: "item"; readonly on: string; readonly of: PlaceDefinition; readonly allow: readonly ("change" | "replace")[] }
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
  readonly steps?: { readonly [name: string]: Load<unknown> }
}
export type Definition = PlaceDefinition | ItemDefinition | OperationDefinition | EventDefinition | StateDefinition
/** What a need points to: a capability, an operation, a readable state or the settings of the plugin. */
export interface Needed extends Named {
  readonly input?: unknown; readonly output?: unknown; readonly effect?: EffectKind
  readonly key?: unknown; readonly value?: unknown; readonly object?: unknown; readonly only?: { readonly required?: true }
}
export interface SettingDescriptor extends Described {
  readonly name: string; readonly title: string; readonly for: "person" | "everyone"
  readonly sendTo?: readonly (string | { readonly setting: string })[]; readonly schema?: unknown; readonly default?: Json; readonly publicType?: true
}
export const definitionKinds: readonly string[] = ["place", "item", "operation", "event", "state"]

// A readable state describes a state of another plugin, so it is never a definition.
export const isDefinition = (value: unknown): value is Definition =>
  isDescribed(value) && definitionKinds.includes(value.kind) && (value.kind !== "state" || "own" in value)

/** Whether a contract package writes the definition: everything but a state that only its plugin reads. */
export const isOpened = (definition: Definition): boolean => definition.kind !== "state" || definition.allow.includes("read")

/** The definitions among the exports, each under one name: the smallest by code units when it has several. */
export const exportNames = (exports: readonly (readonly [string, unknown])[]): ReadonlyMap<Definition, string> => {
  const names = new Map<Definition, string>()
  for (const [name, value] of exports) {
    if (!isDefinition(value)) continue
    const known = names.get(value)
    if (known === undefined || name < known) names.set(value, name)
  }
  return names
}

export const renamed = ({ renamedFrom }: Named) => (renamedFrom === undefined ? {} : { renamedFrom: [...renamedFrom] })

export const objectOf = (object: ManifestObject | undefined): { readonly object?: ManifestObject } => {
  if (object === undefined) return {}
  const { type, id, revision } = object
  return { object: { id, ...(type === undefined ? {} : { type }), ...(revision === undefined ? {} : { revision }) } }
}

/** The names that a contract package would write. */
export const checkExportNames = (names: ReadonlyMap<Definition, string>, report: (code: ProblemCode, at: string, message: string) => void): void => {
  const taken = new Map<string, string>()
  for (const [definition, name] of [...names].toSorted(([left], [right]) => (left.id < right.id ? 1 : -1))) {
    if (!isOpened(definition)) continue
    if (!isExportName(name)) report("bad-export-name", definition.id, `"${name}" cannot name an export`)
    const other = taken.get(name)
    if (other !== undefined && other !== definition.id) {
      report("duplicate-export", definition.id, `"${other}" and "${definition.id}" are both exported as "${name}"`)
    }
    taken.set(name, definition.id)
  }
}
