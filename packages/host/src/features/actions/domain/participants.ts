import { matchesCollectionTarget } from "@extension-foundation/core"
import type { Manifest, ManifestContribution, ManifestItem, ManifestOperation } from "@extension-foundation/core"
import type { ApplicationCollection } from "./application-collections.ts"
import { applyChanges, pickHandler, pickReplacement } from "./conflicts.ts"
import type { Conflict, Picked } from "./conflicts.ts"
import { inOrder } from "./order.ts"

export interface PlanChoices {
  readonly picked: { readonly [target: string]: string }
  readonly order: { readonly [target: string]: readonly string[] }
}

export interface Participant extends ManifestContribution {
  readonly plugin: string
  readonly version: string
}

export interface PlannedOperation {
  readonly declared: Omit<ManifestOperation, "exportName">
  readonly application?: ApplicationCollection
  readonly reviewOrder?: readonly string[]
  readonly handler?: Participant
  readonly replacement?: Participant
  readonly collects: readonly Participant[]
  readonly checks: readonly Participant[]
  readonly wraps: readonly Participant[]
}

export interface PlacedEntry {
  readonly id: string
  readonly contribution: string
  readonly plugin: string
  readonly fields: ManifestContribution["fields"]
}

export interface ActionPlan {
  readonly operations: ReadonlyMap<string, PlannedOperation>
  readonly places: ReadonlyMap<string, readonly PlacedEntry[]>
  readonly observers: ReadonlyMap<string, readonly Participant[]>
  readonly events: ReadonlyMap<string, Manifest["opens"]["events"][number]>
  readonly conflicts: readonly Conflict[]
}

interface Opened {
  readonly operations: ReadonlyMap<string, { readonly declared: Omit<ManifestOperation, "exportName">; readonly plugin?: string; readonly application?: ApplicationCollection }>
  readonly items: ReadonlyMap<string, ManifestItem & { readonly plugin: string }>
  readonly placed: ReadonlyMap<string, Participant>
}

const opened = (manifests: readonly Manifest[], contributions: readonly Participant[], applications: readonly ApplicationCollection[]): Opened => ({
  operations: new Map<string, { readonly declared: Omit<ManifestOperation, "exportName">; readonly plugin?: string; readonly application?: ApplicationCollection }>([
    ...manifests.flatMap((m) => m.opens.operations.filter((declared) => !applications.some((app) => app.id === declared.id)).map((declared) => [declared.id, { declared, plugin: m.id }] as const)),
    ...applications.map((application) => [application.id, { declared: { id: application.id, input: application.input, output: application.finding,
      allow: ["collect"] as const, uses: [], readOnly: true as const }, application }] as const),
  ]),
  items: new Map(manifests.flatMap((m) => m.opens.items.map((i) => [i.id, { ...i, plugin: m.id }]))),
  placed: new Map(contributions.filter(({ action }) => action === "add").map((c) => [c.id, c])),
})

// Own contributions are always allowed: `allow` opens a target to others.
const allowed = (entry: Participant, { operations, items, placed }: Opened): boolean => {
  const { action, target, plugin } = entry
  if (action === "add") {
    return true
  }
  if (action === "change" || action === "replace") {
    const item = placed.get(target)
    if (item !== undefined) {
      const open: readonly string[] = items.get(target)?.allow ?? []
      return item.plugin === plugin || open.includes(action)
    }
  }
  const operation = operations.get(target)
  const open: readonly string[] = operation?.declared.allow ?? []
  return operation === undefined || operation.plugin === plugin || open.includes(action)
}

const eligibleEntries = (manifests: readonly Manifest[], applications: readonly ApplicationCollection[]) => {
  const sorted = manifests.toSorted((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)
  const all = sorted.flatMap(m => m.contributes.map((entry): Participant => ({ ...entry, plugin: m.id, version: m.version })))
  const compatible = (entry: Participant) => {
    if (applications.some(app => app.builtIn.id === entry.id)) {return false}
    const app = applications.find(value => value.id === entry.target)
    if (app === undefined) {return true}
    const needs = sorted.find(manifest => manifest.id === entry.plugin)?.needs ?? []
    return matchesCollectionTarget(entry, needs, app)
  }
  return { sorted, all, eligible: all.filter(compatible), compatible }
}

/** Uses the same placement and allow policy as the published action plan. */
export function replacementEligible(manifests: readonly Manifest[], target: string, contribution: string,
  applications: readonly ApplicationCollection[]): boolean {
  const { sorted, eligible } = eligibleEntries(manifests, applications)
  const matching = eligible.filter(entry => entry.id === contribution && entry.target === target && entry.action === "replace")
  if (matching.length !== 1) {return false}
  const found = opened(sorted, eligible, applications)
  if (!found.operations.has(target) && !found.placed.has(target)) {return false}
  return allowed(matching.at(0)!, found)
}

const byTarget = (entries: readonly Participant[]) => Map.groupBy(entries, (entry) => entry.target)

const actionOf = (entries: readonly Participant[] | undefined, action: ManifestContribution["action"]) =>
  (entries ?? []).filter((entry) => entry.action === action)

// Targets are free text: a `Map` cannot confuse them with members of an object.
interface Chosen {
  readonly picked: Picked
  readonly order: ReadonlyMap<string, readonly string[]>
}

const planOperation = (
  owner: { readonly declared: Omit<ManifestOperation, "exportName">; readonly plugin?: string; readonly application?: ApplicationCollection },
  entries: readonly Participant[] | undefined,
  choices: Chosen,
) => {
  const { declared, application } = owner
  const order = application?.order ?? choices.order.get(declared.id)
  const handler = owner.plugin === undefined ? { chosen: undefined, conflict: undefined } :
    pickHandler(actionOf(entries, "handle"), choices.picked, { id: declared.id, owner: owner.plugin })
  const replacement = pickReplacement(actionOf(entries, "replace"), choices.picked, declared.id)
  const planned: PlannedOperation = {
    declared,
    ...(application === undefined ? {} : { application, reviewOrder: inOrder([
      { id: application.builtIn.id }, ...actionOf(entries, "collect"),
    ], order).map(({ id }) => id) }),
    ...(handler.chosen === undefined ? {} : { handler: handler.chosen }),
    ...(replacement.chosen === undefined ? {} : { replacement: replacement.chosen }),
    collects: inOrder(actionOf(entries, "collect"), order),
    checks: inOrder(actionOf(entries, "check"), order),
    wraps: inOrder(actionOf(entries, "wrap"), order),
  }
  return { planned, conflicts: [handler.conflict, replacement.conflict].filter((c) => c !== undefined) }
}

const planItem = (item: Participant, entries: readonly Participant[] | undefined, choices: Chosen) => {
  const changed = applyChanges(item, actionOf(entries, "change"), choices.picked)
  const replacement = pickReplacement(actionOf(entries, "replace"), choices.picked, item.id)
  const drawn = replacement.chosen ?? item
  const placed: PlacedEntry = { id: item.id, contribution: drawn.id, plugin: drawn.plugin, fields: changed.fields }
  const conflicts = replacement.conflict === undefined ? changed.conflicts : [...changed.conflicts, replacement.conflict]
  return { placed, conflicts }
}

/** `instead` of a spot: only the chosen replacement acts and several without a choice are a conflict.
 * The conflict names the spot as its target; the left-out contributions stay installed for a later choice. */
const planSpotInstead = (place: string, planned: readonly { readonly placed: PlacedEntry; readonly conflicts: readonly Conflict[] }[],
  picked: Picked): { readonly planned: readonly { readonly placed: PlacedEntry; readonly conflicts: readonly Conflict[] }[]; readonly conflicts: readonly Conflict[] } => {
  const instead = planned.filter(({ placed }) => placed.fields.at === "instead")
  if (instead.length === 0) {return { planned, conflicts: [] }}
  const replacement = pickReplacement(instead.map(({ placed }) => ({ id: placed.contribution })), picked, place)
  const chosen = replacement.chosen?.id
  return {
    planned: planned.filter(({ placed }) => placed.fields.at !== "instead" || placed.contribution === chosen),
    conflicts: replacement.conflict === undefined ? [] : [replacement.conflict],
  }
}

const planPlaces = (found: Opened, targeted: ReadonlyMap<string, readonly Participant[]>, choices: Chosen) => {
  const places = new Map<string, readonly PlacedEntry[]>()
  const conflicts: Conflict[] = []
  for (const [place, items] of byTarget([...found.placed.values()])) {
    const planned = inOrder(items, choices.order.get(place)).map((item) => planItem(item, targeted.get(item.id), choices))
    const spot = planSpotInstead(place, planned, choices.picked)
    places.set(place, spot.planned.map(({ placed }) => placed))
    conflicts.push(...planned.flatMap((entry) => entry.conflicts), ...spot.conflicts)
  }
  return { places, conflicts }
}

const conflictKey = ({ target, field }: Conflict): string => `${target}#${field ?? ""}`

/** Everything the active plugins add up to. The order of installation has no effect. */
export function planActions(manifests: readonly Manifest[], given: PlanChoices, applications: readonly ApplicationCollection[] = []): ActionPlan {
  const owners = new Set<string>()
  for (const application of applications) {
    if (owners.has(application.id)) {
      throw Object.assign(new Error("application collection owner conflict"), { code: "actions.application-owner-conflict" })
    }
    owners.add(application.id)
  }
  const choices: Chosen = {
    picked: new Map(Object.entries(given.picked)),
    order: new Map(Object.entries(given.order)),
  }
  const { sorted, all, eligible, compatible } = eligibleEntries(manifests, applications)
  const found = opened(sorted, eligible, applications)
  const targeted = byTarget(eligible.filter((entry) => allowed(entry, found)))
  const refused = all
    .filter((entry) => !compatible(entry) || !allowed(entry, found))
    .map((entry): Conflict => ({ target: entry.target, contributions: [entry.id] }))
  const operations = [...found.operations.values()].map((o) => planOperation(o, targeted.get(o.declared.id), choices))
  const places = planPlaces(found, targeted, choices)
  const observers = [...targeted].map(([target, entries]) => {
    return [target, inOrder(actionOf(entries, "observe"), choices.order.get(target))] as const
  })
  const ownerConflicts = sorted.flatMap((manifest) => manifest.opens.operations.filter((operation) => applications.some((app) => app.id === operation.id))
    .map((operation): Conflict => ({ target: operation.id, contributions: [manifest.id] })))
  const conflicts = [...refused, ...ownerConflicts, ...operations.flatMap((o) => o.conflicts), ...places.conflicts]
  return {
    operations: new Map(operations.map(({ planned }) => [planned.declared.id, planned])),
    places: places.places,
    observers: new Map(observers),
    events: new Map(sorted.flatMap((m) => m.opens.events.map((event) => [event.id, event] as const))),
    conflicts: conflicts.toSorted((left, right) => (conflictKey(left) < conflictKey(right) ? -1 : 1)),
  }
}
