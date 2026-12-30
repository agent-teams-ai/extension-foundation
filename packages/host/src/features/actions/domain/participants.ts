import type { Manifest, ManifestContribution, ManifestItem, ManifestOperation } from "@extension-foundation/core"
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
  readonly declared: ManifestOperation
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
  readonly operations: ReadonlyMap<string, ManifestOperation & { readonly plugin: string }>
  readonly items: ReadonlyMap<string, ManifestItem & { readonly plugin: string }>
  readonly placed: ReadonlyMap<string, Participant>
}

const opened = (manifests: readonly Manifest[], contributions: readonly Participant[]): Opened => ({
  operations: new Map(manifests.flatMap((m) => m.opens.operations.map((o) => [o.id, { ...o, plugin: m.id }]))),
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
  const open: readonly string[] = operation?.allow ?? []
  return operation === undefined || operation.plugin === plugin || open.includes(action)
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
  declared: ManifestOperation & { readonly plugin: string },
  entries: readonly Participant[] | undefined,
  choices: Chosen,
) => {
  const order = choices.order.get(declared.id)
  const handler = pickHandler(actionOf(entries, "handle"), choices.picked, { id: declared.id, owner: declared.plugin })
  const replacement = pickReplacement(actionOf(entries, "replace"), choices.picked, declared.id)
  const planned: PlannedOperation = {
    declared,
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

const planPlaces = (found: Opened, targeted: ReadonlyMap<string, readonly Participant[]>, choices: Chosen) => {
  const places = new Map<string, readonly PlacedEntry[]>()
  const conflicts: Conflict[] = []
  for (const [place, items] of byTarget([...found.placed.values()])) {
    const planned = inOrder(items, choices.order.get(place)).map((item) => planItem(item, targeted.get(item.id), choices))
    places.set(place, planned.map(({ placed }) => placed))
    conflicts.push(...planned.flatMap((entry) => entry.conflicts))
  }
  return { places, conflicts }
}

const conflictKey = ({ target, field }: Conflict): string => `${target}#${field ?? ""}`

/** Everything the active plugins add up to. The order of installation has no effect. */
export function planActions(manifests: readonly Manifest[], given: PlanChoices): ActionPlan {
  const choices: Chosen = {
    picked: new Map(Object.entries(given.picked)),
    order: new Map(Object.entries(given.order)),
  }
  const sorted = manifests.toSorted((left, right) => (left.id < right.id ? -1 : 1))
  const all = sorted.flatMap((m) => m.contributes.map((c): Participant => ({ ...c, plugin: m.id, version: m.version })))
  const found = opened(sorted, all)
  const targeted = byTarget(all.filter((entry) => allowed(entry, found)))
  const refused = all
    .filter((entry) => !allowed(entry, found))
    .map((entry): Conflict => ({ target: entry.target, contributions: [entry.id] }))
  const operations = [...found.operations.values()].map((o) => planOperation(o, targeted.get(o.id), choices))
  const places = planPlaces(found, targeted, choices)
  const observers = [...targeted].map(([target, entries]) => {
    return [target, inOrder(actionOf(entries, "observe"), choices.order.get(target))] as const
  })
  const conflicts = [...refused, ...operations.flatMap((o) => o.conflicts), ...places.conflicts]
  return {
    operations: new Map(operations.map(({ planned }) => [planned.declared.id, planned])),
    places: places.places,
    observers: new Map(observers),
    events: new Map(sorted.flatMap((m) => m.opens.events.map((event) => [event.id, event] as const))),
    conflicts: conflicts.toSorted((left, right) => (conflictKey(left) < conflictKey(right) ? -1 : 1)),
  }
}
