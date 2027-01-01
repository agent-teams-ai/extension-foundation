type ApplicationCollection = { readonly id: string; readonly contract: string; readonly builtIn: { readonly id: string } }
import { describeCapability, matchesCollectionTarget, notify } from "@extension-foundation/core"
import type {
  DescribedCapability, Json, JsonSchema, Manifest, ManifestContribution, ManifestOperation, ManifestSetting, NeedUse,
} from "@extension-foundation/core"
import { Compile } from "typebox/compile"
import { onePerPlugin, renamesOf } from "./current-names.ts"

export interface Problem {
  readonly code: "need-without-object" | "open-capability" | "bad-limit" | "bad-on" | "read-only" | "name-taken" | "incompatible-target"
  readonly at: string
  readonly need: string
}

/** What somebody offers under an ID. A target that is not here is left to the preview. */
interface Target {
  readonly object?: readonly string[]
  readonly only?: DescribedCapability["only"]
  readonly capability?: DescribedCapability
  readonly operation?: ManifestOperation
  readonly viewInput?: JsonSchema
}

/** One need as written, with what the outer operation receives. */
interface Written {
  readonly at: string
  readonly use: NeedUse
  /** The code answers an operation without a person choosing the object. */
  readonly answers: boolean
  /** The code never gets this use: a handler of an own operation with `uses` gets those. */
  readonly ignored?: true
  /** The input of the operation around the need; `null`: there is none; absent: nobody offers it. */
  readonly outer?: JsonSchema | null
}

interface Known {
  readonly targets: ReadonlyMap<string, Target>
  /** Of every known manifest: they may answer an operation. */
  readonly contributions: readonly ManifestContribution[]
  readonly settings: ReadonlyMap<string, ManifestSetting>
}

const targetsOf = (capabilities: readonly DescribedCapability[], manifests: readonly Manifest[]): ReadonlyMap<string, Target> => {
  const plain = manifests.flatMap(({ opens, state }) => [...opens.items, ...opens.events, ...state])
  const places = manifests.flatMap(({ opens }) => opens.places)
  const operations = manifests.flatMap(({ opens }) => opens.operations)
  return new Map<string, Target>([
    ...plain.map(({ id }): [string, Target] => [id, {}]),
    ...places.map(({ id, input }): [string, Target] => [id, { viewInput: input }]),
    ...operations.map((operation): [string, Target] => {
      const { id, object } = operation
      return [id, { operation, ...(typeof object === "object" ? { object } : {}) }]
    }),
    ...capabilities.map((capability): [string, Target] => {
      const { id, object, only } = capability
      return [id, { capability, ...(object === undefined ? {} : { object: object.id }), ...(only === undefined ? {} : { only }) }]
    }),
  ])
}

/** A `replace` of a known operation runs as its replacement; of an unknown target, one with views stands for an item. */
const replacesOperation = ({ action, views = [] }: ManifestContribution, offered: Target | undefined): boolean =>
  action === "replace" && (offered === undefined ? views.length === 0 : offered.operation !== undefined)

const samePlugin = (left: string, right: string): boolean =>
  left.slice(0, left.lastIndexOf("/")) === right.slice(0, right.lastIndexOf("/"))

const ownUsesIgnored = ({ id, action }: ManifestContribution, operation: ManifestOperation): boolean =>
  action === "handle" && operation.uses.length > 0 && samePlugin(id, operation.id)

const writtenBy = (contribution: ManifestContribution, targets: Known["targets"]): readonly Written[] => {
  const { id, action, target, uses } = contribution
  const offered = targets.get(target)
  const answers = action === "handle" || replacesOperation(contribution, offered)
  const none = action === "add" || action === "change" || (action === "replace" && !replacesOperation(contribution, offered))
    || (offered !== undefined && offered.operation === undefined)
  const input = offered?.operation?.input
  const viewInput = action === "add" && (contribution.views?.length ?? 0) > 0 && contribution.input === undefined
    ? offered?.viewInput : undefined
  const outer = viewInput === undefined ? (none ? { outer: null } : input === undefined ? {} : { outer: input }) : { outer: viewInput }
  const ignored = offered?.operation !== undefined && ownUsesIgnored(contribution, offered.operation)
  return uses.map((use) => ({ at: id, use, answers, ...outer, ...(ignored ? { ignored: true as const } : {}) }))
}

const written = (manifest: Manifest, targets: Known["targets"]): readonly Written[] => [
  ...manifest.contributes.flatMap((contribution) => writtenBy(contribution, targets)),
  ...manifest.opens.operations.flatMap(({ id, uses, input }) => uses.map((use) => ({ at: id, use, answers: true, outer: input }))),
]

const hasField = (schema: JsonSchema, field: string): boolean => {
  const { properties } = schema
  return typeof properties === "object" && properties !== null && Object.hasOwn(properties, field)
}

const badOn = ({ use, outer }: Written, target: Target, settings: Known["settings"]): boolean => {
  const { on } = use
  if (on === undefined || on === "every") {
    return false
  }
  const bindings = Object.entries(on)
  const fields = new Set(target.object)
  if (target.object === undefined || bindings.length !== fields.size || !bindings.every(([part]) => fields.has(part))) {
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

const badLimit = (only: Json, target: Target, settings: Known["settings"]): boolean => {
  if (target.only === undefined) {
    return true
  }
  const limit = withDefaults(only, settings)
  return limit === undefined || !Compile(target.only.schema).Check(limit)
}

const codesOf = (need: Written, { targets, settings }: Known): readonly Problem["code"][] => {
  const { use, answers } = need
  const target = targets.get(use.id)
  if (target === undefined) {
    return []
  }
  const { only } = use
  return [
    ...(!need.ignored && answers && target.object !== undefined && use.on === undefined ? ["need-without-object" as const] : []),
    ...(!need.ignored && badOn(need, target, settings) ? ["bad-on" as const] : []),
    ...(target.only?.required === true && only === undefined ? ["open-capability" as const] : []),
    ...(only !== undefined && badLimit(only, target, settings) ? ["bad-limit" as const] : []),
  ]
}

// An application need not list what the platform itself offers; only the effect is read here.
const platform = new Map([describeCapability(notify, () => "")].map((capability) => [capability.id, capability]))

/** Whether this contribution is code that runs for the operation: its `uses` are what the code really gets. */
// Only a handler of an operation of its own plugin gets the `uses` of the operation instead of its own.
const answersFor = (contribution: ManifestContribution, operation: ManifestOperation): boolean => {
  const { action, target } = contribution
  if (target !== operation.id) {
    return false
  }
  return action === "replace" || (action === "handle" && !ownUsesIgnored(contribution, operation))
}

/** An operation without `readOnly` starts at `change`; one with it has what it raises and what runs for it needs. */
const aboveRead = (id: string, known: Known, visited: Set<string>): boolean => {
  const target = known.targets.get(id)
  const capability = target === undefined ? platform.get(id) : target.capability
  if (capability !== undefined) {
    return capability.effect !== "read"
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
  capabilities: readonly DescribedCapability[], manifest: Manifest, active: readonly Manifest[], applications: readonly ApplicationCollection[] = [],
): readonly Problem[] {
  const manifests = onePerPlugin([...active, manifest])
  const known: Known = {
    targets: targetsOf(capabilities, manifests),
    contributions: manifests.flatMap((entry) => entry.contributes),
    settings: new Map(manifest.settings.map((setting) => [setting.name, setting])),
  }
  const claimed = renamesOf(capabilities, manifests).taken.filter((claim) => claim.plugin === manifest.id)
  const opened = [...manifest.opens.operations, ...manifest.opens.places, ...manifest.opens.items, ...manifest.opens.events, ...manifest.state]
  const problems: readonly Problem[] = [
    ...opened.filter((entry) => applications.some((app) => app.id === entry.id)).map((entry) => ({ code: "name-taken" as const, at: entry.id, need: entry.id })),
    ...manifest.contributes.filter((entry) => applications.some((app) => app.builtIn.id === entry.id)).map((entry) => ({ code: "name-taken" as const, at: entry.id, need: entry.id })),
    ...manifest.contributes.flatMap((entry): readonly Problem[] => {
      const app = applications.find((value) => value.id === entry.target)
      if (app === undefined) {
        const exists = manifests.some((owner) => owner.opens.operations.some((operation) => operation.id === entry.target))
        return entry.action !== "collect" || exists ? [] : [{ code: "incompatible-target", at: entry.id, need: entry.target }]
      }
      return matchesCollectionTarget(entry, manifest.needs, app)
        ? [] : [{ code: "incompatible-target", at: entry.id, need: entry.target }]
    }),
    ...claimed.map(({ id, old }) => ({ code: "name-taken" as const, at: id, need: old })),
    ...written(manifest, known.targets).flatMap((need) =>
      codesOf(need, known).map((code) => ({ code, at: need.at, need: need.use.id }))),
    ...writes(manifest, known),
  ]
  return [...new Map(problems.map((problem) => [`${problem.code} ${problem.at} ${problem.need}`, problem])).values()]
}
