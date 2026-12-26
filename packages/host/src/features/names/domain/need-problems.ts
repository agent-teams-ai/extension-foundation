import type {
  DescribedCapability, Json, JsonSchema, Manifest, ManifestContribution, ManifestOperation, ManifestSetting, NeedUse,
} from "@extension-foundation/core"
import { Compile } from "typebox/compile"
import { onePerPlugin, renamesOf } from "./current-names.ts"

export interface Problem {
  readonly code: "need-without-object" | "open-capability" | "bad-limit" | "bad-on" | "read-only" | "name-taken"
  readonly at: string
  readonly need: string
}

/** What somebody offers under an ID. A target that is not here is left to the preview. */
interface Target {
  readonly object?: readonly string[]
  readonly only?: DescribedCapability["only"]
  readonly capability?: DescribedCapability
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
  readonly settings: ReadonlyMap<string, ManifestSetting>
}

const targetsOf = (capabilities: readonly DescribedCapability[], manifests: readonly Manifest[]): ReadonlyMap<string, Target> => {
  const plain = manifests.flatMap(({ opens, state }) => [...opens.places, ...opens.items, ...opens.events, ...state])
  const operations = manifests.flatMap(({ opens }) => opens.operations)
  return new Map<string, Target>([
    ...plain.map(({ id }): [string, Target] => [id, {}]),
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

const writtenBy = (contribution: ManifestContribution, targets: Known["targets"]): readonly Written[] => {
  const { id, action, target, uses } = contribution
  const offered = targets.get(target)
  const answers = action === "handle" || (action === "replace" && offered?.operation !== undefined)
  const none = action === "add" || action === "change" || (offered !== undefined && offered.operation === undefined)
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
    ...(answers && target.object !== undefined && use.on === undefined ? ["need-without-object" as const] : []),
    ...(badOn(need, target, settings) ? ["bad-on" as const] : []),
    ...(target.only?.required === true && only === undefined ? ["open-capability" as const] : []),
    ...(only !== undefined && badLimit(only, target, settings) ? ["bad-limit" as const] : []),
  ]
}

/** An operation without `readOnly` starts at `change`; one with it has what it raises and needs. */
const aboveRead = (id: string, targets: Known["targets"], visited: Set<string>): boolean => {
  const target = targets.get(id)
  if (target?.capability !== undefined) {
    return target.capability.effect !== "read"
  }
  const operation = target?.operation
  if (operation === undefined || visited.has(id)) {
    return false
  }
  visited.add(id)
  return operation.readOnly !== true || operation.raise?.effect !== undefined
    || operation.uses.some((use) => aboveRead(use.id, targets, visited))
}

const writes = (manifest: Manifest, targets: Known["targets"]): readonly Problem[] =>
  manifest.opens.operations.filter((operation) => operation.readOnly === true).flatMap(({ id, uses }) => uses
    .filter((use) => aboveRead(use.id, targets, new Set([id])))
    .map((use) => ({ code: "read-only" as const, at: id, need: use.id })))

/** For a manifest and the other active ones, all with current names. */
export function needProblems(
  capabilities: readonly DescribedCapability[], manifest: Manifest, active: readonly Manifest[],
): readonly Problem[] {
  const manifests = onePerPlugin([...active, manifest])
  const known: Known = {
    targets: targetsOf(capabilities, manifests),
    settings: new Map(manifest.settings.map((setting) => [setting.name, setting])),
  }
  const claimed = renamesOf(capabilities, manifests).taken.filter((claim) => claim.plugin === manifest.id)
  const problems: readonly Problem[] = [
    ...claimed.map(({ id, old }) => ({ code: "name-taken" as const, at: id, need: old })),
    ...written(manifest, known.targets).flatMap((need) =>
      codesOf(need, known).map((code) => ({ code, at: need.at, need: need.use.id }))),
    ...writes(manifest, known.targets),
  ]
  return [...new Map(problems.map((problem) => [`${problem.code} ${problem.at} ${problem.need}`, problem])).values()]
}
