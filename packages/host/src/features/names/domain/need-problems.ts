import { describeCapability, notify } from "@extension-foundation/core"
import type {
  DescribedCapability, Json, JsonSchema, Manifest, ManifestContribution, ManifestOperation, ManifestSetting, NeedUse,
} from "@extension-foundation/core"
import { Compile } from "typebox/compile"
import { onePerPlugin, renamesOf } from "./current-names.ts"

/** `parts`: a group. */
type Capability = DescribedCapability & { readonly parts?: readonly string[] }

export interface Problem {
  readonly code: "need-without-object" | "open-capability" | "bad-limit" | "bad-on" | "read-only" | "name-taken"
  readonly at: string
  readonly need: string
}

/** What somebody offers under an ID. A target that is not here is left to the preview. */
interface Target {
  /** The capabilities that a group stands for. */
  readonly parts?: readonly string[]
  readonly object?: readonly string[]
  readonly only?: DescribedCapability["only"]
  readonly capability?: Capability
  readonly operation?: ManifestOperation
}

/** One need as written, with what the outer operation receives. */
interface Written {
  readonly at: string
  readonly use: NeedUse
  /** The code answers an operation without a person choosing the object. */
  readonly answers: boolean
  /** The input of the operation around the need; `null`: there is none; absent: nobody offers it. */
  readonly outer?: JsonSchema | null
}

interface Known {
  readonly targets: ReadonlyMap<string, Target>
  /** Of every known manifest: they may answer an operation. */
  readonly contributions: readonly ManifestContribution[]
  readonly settings: ReadonlyMap<string, ManifestSetting>
}

const targetsOf = (capabilities: readonly Capability[], manifests: readonly Manifest[]): ReadonlyMap<string, Target> => {
  const plain = manifests.flatMap(({ opens, state }) => [...opens.places, ...opens.items, ...opens.events, ...state])
  const operations = manifests.flatMap(({ opens }) => opens.operations)
  return new Map<string, Target>([
    ...plain.map(({ id }): [string, Target] => [id, {}]),
    ...operations.map((operation): [string, Target] => {
      const { id, object } = operation
      return [id, { operation, ...(typeof object === "object" ? { object } : {}) }]
    }),
    ...capabilities.map((capability): [string, Target] => {
      const { id, object, only, parts } = capability
      return [id, { capability, ...(parts === undefined ? {} : { parts }), ...(object === undefined ? {} : { object: object.id }), ...(only === undefined ? {} : { only }) }]
    }),
  ])
}

/** A `replace` of a known operation runs as its replacement; of an unknown target, one with views stands for an item. */
const replacesOperation = ({ action, views = [] }: ManifestContribution, offered: Target | undefined): boolean =>
  action === "replace" && (offered === undefined ? views.length === 0 : offered.operation !== undefined)

const writtenBy = (contribution: ManifestContribution, targets: Known["targets"]): readonly Written[] => {
  const { id, action, target, uses } = contribution
  const offered = targets.get(target)
  const answers = action === "handle" || replacesOperation(contribution, offered)
  const none = action === "add" || action === "change" || (action === "replace" && !replacesOperation(contribution, offered))
    || (offered !== undefined && offered.operation === undefined)
  const input = offered?.operation?.input
  const outer = none ? { outer: null } : input === undefined ? {} : { outer: input }
  return uses.map((use) => ({ at: id, use, answers, ...outer }))
}

const written = (manifest: Manifest, targets: Known["targets"]): readonly Written[] => [
  ...manifest.contributes.flatMap((contribution) => writtenBy(contribution, targets)),
  ...manifest.opens.operations.flatMap(({ id, uses, input }) => uses.map((use) => ({ at: id, use, answers: true, outer: input }))),
]

const hasField = (schema: JsonSchema, field: string): boolean => {
  const { properties } = schema
  return typeof properties === "object" && properties !== null && Object.hasOwn(properties, field)
}

/** What is offered under an ID and, for a group, under each of its parts. */
const membersOf = (id: string, targets: Known["targets"], visited: Set<string> = new Set()): readonly Target[] => {
  const target = targets.get(id)
  if (target === undefined || visited.has(id)) {
    return []
  }
  visited.add(id)
  return [target, ...(target.parts ?? []).flatMap((part) => membersOf(part, targets, visited))]
}

const badOn = ({ use, outer }: Written, members: readonly Target[], settings: Known["settings"]): boolean => {
  const { on } = use
  if (on === undefined || on === "every") {
    return false
  }
  const bindings = Object.entries(on)
  const objects = members.flatMap(({ object }) => object === undefined ? [] : [new Set(object)])
  const fits = (fields: ReadonlySet<string>): boolean => bindings.length === fields.size && bindings.every(([part]) => fields.has(part))
  if (objects.length === 0 || !objects.every(fits)) {
    return true
  }
  return bindings.some(([, value]) => {
    if (typeof value !== "string") {
      return settings.get(value.setting)?.kind !== "value"
    }
    return outer === null || (outer !== undefined && !hasField(outer, value))
  })
}

const settingName = (value: object): string | undefined => {
  const entries = Object.entries(value)
  const { setting } = Object.fromEntries(entries)
  return entries.length === 1 && typeof setting === "string" ? setting : undefined
}

const isList = (value: Json): value is readonly Json[] => Array.isArray(value)

/** The limit with the default of each named setting; `undefined` if one is no value setting. */
const withDefaults = (value: Json, settings: Known["settings"]): Json | undefined => {
  if (typeof value !== "object" || value === null) {
    return value
  }
  const name = isList(value) ? undefined : settingName(value)
  if (name !== undefined) {
    const setting = settings.get(name)
    return setting?.kind === "value" ? setting.default : undefined
  }
  const entries = Object.entries(value).map(([key, child]) => [key, withDefaults(child, settings)] as const)
  if (entries.some(([, child]) => child === undefined)) {
    return undefined
  }
  return isList(value) ? entries.map(([, child]) => child as Json) : Object.fromEntries(entries) as Json
}

const badLimit = (only: Json, members: readonly Target[], settings: Known["settings"]): boolean => {
  const limits = members.flatMap((member) => member.only === undefined ? [] : [member.only])
  const limit = withDefaults(only, settings)
  return limits.length === 0 || limit === undefined || !limits.every(({ schema }) => Compile(schema).Check(limit))
}

const codesOf = (need: Written, { targets, settings }: Known): readonly Problem["code"][] => {
  const { use, answers } = need
  const members = membersOf(use.id, targets)
  if (members.length === 0) {
    return []
  }
  const { only } = use
  return [
    ...(answers && members.some(({ object }) => object !== undefined) && use.on === undefined ? ["need-without-object" as const] : []),
    ...(badOn(need, members, settings) ? ["bad-on" as const] : []),
    ...(members.some((member) => member.only?.required === true) && only === undefined ? ["open-capability" as const] : []),
    ...(only !== undefined && badLimit(only, members, settings) ? ["bad-limit" as const] : []),
  ]
}

// An application need not list what the platform itself offers; only the effect is read here.
const platform = new Map<string, Capability>([describeCapability(notify, () => "")].map((capability) => [capability.id, capability]))

const samePlugin = (left: string, right: string): boolean =>
  left.slice(0, left.lastIndexOf("/")) === right.slice(0, right.lastIndexOf("/"))

/** Whether this contribution is code that runs for the operation: its `uses` are what the code really gets. */
// Only a handler of an operation of its own plugin gets the `uses` of the operation instead of its own.
const answersFor = (contribution: ManifestContribution, operation: ManifestOperation): boolean => {
  const { id, action, target } = contribution
  if (target !== operation.id) {
    return false
  }
  return action === "replace" || (action === "handle" && !(operation.uses.length > 0 && samePlugin(id, operation.id)))
}

/** An operation without `readOnly` starts at `change`; one with it has what it raises and what runs for it needs. */
const aboveRead = (id: string, known: Known, visited: Set<string>): boolean => {
  const target = known.targets.get(id)
  const capability = target === undefined ? platform.get(id) : target.capability
  if (capability !== undefined) {
    const parts = capability.parts ?? []
    if (capability.effect !== "read" || visited.has(id)) {
      return capability.effect !== "read"
    }
    visited.add(id)
    return parts.some((part) => aboveRead(part, known, visited))
  }
  const operation = target?.operation
  if (operation === undefined || visited.has(id)) {
    return false
  }
  visited.add(id)
  const answerers = known.contributions.filter((contribution) => answersFor(contribution, operation))
  return operation.readOnly !== true || operation.raise?.effect !== undefined
    || [operation, ...answerers].some(({ uses }) => uses.some((use) => aboveRead(use.id, known, visited)))
}

/** What the manifest writes for a read-only operation, its own or another one's, stays at `read`. */
const writes = (manifest: Manifest, known: Known): readonly Problem[] => {
  const tooMuch = (at: string, operation: string, uses: readonly NeedUse[]): readonly Problem[] => uses
    .filter((use) => aboveRead(use.id, known, new Set([operation])))
    .map((use) => ({ code: "read-only" as const, at, need: use.id }))
  const own = manifest.opens.operations.filter((operation) => operation.readOnly === true)
  return [
    ...own.flatMap(({ id, uses, raise }) => [
      ...(raise?.effect === undefined ? [] : [{ code: "read-only" as const, at: id, need: id }]),
      ...tooMuch(id, id, uses),
    ]),
    ...manifest.contributes.flatMap((contribution) => {
      const operation = known.targets.get(contribution.target)?.operation
      return operation?.readOnly === true && answersFor(contribution, operation)
        ? tooMuch(contribution.id, operation.id, contribution.uses)
        : []
    }),
  ]
}

/** For a manifest and the other active ones, all with current names. */
export function needProblems(
  capabilities: readonly Capability[], manifest: Manifest, active: readonly Manifest[],
): readonly Problem[] {
  const manifests = onePerPlugin([...active, manifest])
  const known: Known = {
    targets: targetsOf(capabilities, manifests),
    contributions: manifests.flatMap((entry) => entry.contributes),
    settings: new Map(manifest.settings.map((setting) => [setting.name, setting])),
  }
  const claimed = renamesOf(capabilities, manifests).taken.filter((claim) => claim.plugin === manifest.id)
  const problems: readonly Problem[] = [
    ...claimed.map(({ id, old }) => ({ code: "name-taken" as const, at: id, need: old })),
    ...written(manifest, known.targets).flatMap((need) =>
      codesOf(need, known).map((code) => ({ code, at: need.at, need: need.use.id }))),
    ...writes(manifest, known),
  ]
  return [...new Map(problems.map((problem) => [`${problem.code} ${problem.at} ${problem.need}`, problem])).values()]
}
