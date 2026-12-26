import { canonicalJson } from "@extension-foundation/core"
import type {
  EffectKind, Json, Manifest, ManifestAction, ManifestContribution, ManifestSetting, NeedUse,
} from "@extension-foundation/core"
import { flowsOf } from "./flows.ts"
import type { Flow } from "./flows.ts"
import { isCapability, joinedSources, SETTINGS } from "./sources.ts"
import type { Importance, Sources } from "./sources.ts"

export type Item =
  | {
      readonly kind: "need"; readonly contribution: string; readonly target: string; readonly effect: EffectKind
      readonly importance: Importance; readonly optional: boolean; readonly on?: NeedUse["on"]; readonly only?: Json
      readonly why?: string
    }
  | { readonly kind: "secret"; readonly name: string; readonly to: readonly string[] }
  | Flow
  | { readonly kind: "takes-part"; readonly contribution: string; readonly action: ManifestAction; readonly target: string }
  | {
      readonly kind: "opens"; readonly operation: string; readonly effect: EffectKind; readonly importance: Importance
      readonly readOnly: boolean
    }
  | { readonly kind: "background"; readonly contribution: string; readonly everyMs: number }

/** The canonical text of an item: equal items have equal texts. */
export const wholeOf = (item: Item): string => {
  if (item.kind !== "need") {
    return canonicalJson(item)
  }
  const { on, ...rest } = item
  return canonicalJson(on === undefined ? rest : { ...rest, on })
}

type Rank = { readonly effect: EffectKind; readonly importance: Importance }
type Ranks = (id: string) => Rank

// A capability that nobody described is a run, and one that says nothing is important.
const ranksOf = ({ capabilities, facts }: Sources): Ranks => {
  const targets = new Map(facts.targets.map((target) => [target.id, target]))
  return (id) => {
    if (isCapability(id)) {
      const known = capabilities.get(id)
      return { effect: known?.effect ?? "run", importance: known?.importance ?? "important" }
    }
    const { effect, importance } = targets.get(id) ?? { effect: "read", importance: "ordinary" }
    return { effect, importance }
  }
}

const needsOf = (contribution: Sources["facts"]["contributions"][number], rank: Ranks): readonly Item[] =>
  contribution.uses.filter(({ id }) => id !== SETTINGS).map(({ id, optional, on, only, why }): Item => ({
    kind: "need", contribution: contribution.caller.contribution, target: id, ...rank(id), optional: optional === true,
    ...(on === undefined ? {} : { on }),
    ...(only === undefined ? {} : { only }),
    ...(why === undefined ? {} : { why }),
  }))

const addressOf = (address: string | { readonly setting: string }, settings: Manifest["settings"]): string => {
  if (typeof address === "string") {
    return address
  }
  const setting = settings.find((entry) => entry.name === address.setting)
  const value = setting?.kind === "value" ? setting.default : undefined
  return `setting:${address.setting}=${typeof value === "string" ? value : canonicalJson(value ?? null)}`
}

const secretsOf = ({ settings }: Manifest): readonly Item[] =>
  settings.filter((entry): entry is Extract<ManifestSetting, { kind: "secret" }> => entry.kind === "secret")
    .map(({ name, sendTo }) => ({ kind: "secret", name, to: sendTo.map((to) => addressOf(to, settings)).toSorted() }))

const UNIT_MS = new Map([["m", 60_000], ["h", 3_600_000], ["d", 86_400_000]])

// What cannot be read is 0, which covers nothing and which nothing covers.
const periodOf = (every: Json | undefined): number => {
  const period = typeof every === "string" ? Number(every.slice(0, -1)) * (UNIT_MS.get(every.slice(-1)) ?? Number.NaN) : 0
  return Number.isFinite(period) && period > 0 ? period : 0
}

const contributionItem = (plugin: string, entry: ManifestContribution): readonly Item[] => {
  const { id: contribution, action, target, fields } = entry
  if (target === "host/schedule") {
    return [{ kind: "background", contribution, everyMs: periodOf(new Map(Object.entries(fields)).get("every")) }]
  }
  // `add` puts an own thing somewhere; every other action on a target of someone else takes part in it.
  return action === "add" || target.startsWith(`${plugin}/`) ? [] : [{ kind: "takes-part", contribution, action, target }]
}

const opensOf = (manifest: Manifest, sources: Sources, rank: Ranks): readonly Item[] =>
  manifest.opens.operations.map(({ id }) => ({
    kind: "opens", operation: id, ...rank(id),
    readOnly: sources.plan.operations.get(id)?.declared.readOnly === true,
  }))

const sortKey = (item: Item): string => {
  if (item.kind === "need") {
    return canonicalJson([item.kind, item.contribution, item.target])
  }
  const name = item.kind === "secret" ? item.name
    : item.kind === "opens" ? item.operation
      : item.kind === "flow" ? item.target : item.contribution
  return canonicalJson([item.kind, name])
}

const compare = (left: readonly [string, string, Item], right: readonly [string, string, Item]): number => {
  const [key, whole] = left
  const [otherKey, otherWhole] = right
  return key === otherKey ? (whole < otherWhole ? -1 : 1) : key < otherKey ? -1 : 1
}

// Equal items are one; the order does not depend on the order of the manifests.
const sorted = (items: readonly Item[]): readonly Item[] => {
  const unique = new Map(items.map((item) => [wholeOf(item), item]))
  return [...unique].map(([whole, item]) => [sortKey(item), whole, item] as const).toSorted(compare).map(([, , item]) => item)
}

/** Everything each active plugin may do, by plugin. */
export function itemsOf(sources: Sources): ReadonlyMap<string, readonly Item[]> {
  const rank = ranksOf(sources)
  const flows = flowsOf(joinedSources(sources))
  const needs = Map.groupBy(sources.facts.contributions, ({ caller }) => caller.plugin)
  const manifests = sources.manifests.toSorted((left, right) => (left.id < right.id ? -1 : 1))
  return new Map(manifests.map((manifest) => [manifest.id, sorted([
    ...(needs.get(manifest.id) ?? []).flatMap((contribution) => needsOf(contribution, rank)),
    ...secretsOf(manifest),
    ...(flows.get(manifest.id) ?? []),
    ...manifest.contributes.flatMap((entry) => contributionItem(manifest.id, entry)),
    ...opensOf(manifest, sources, rank),
  ])]))
}
