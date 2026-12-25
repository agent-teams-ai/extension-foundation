import type { Manifest, ManifestContribution, NeedUse } from "@extension-foundation/core"

export type Kind = "plugin" | "place" | "item" | "operation" | "event" | "state" | "capability"
export interface Node {
  readonly id: string
  readonly kind: Kind
  readonly missing?: true
}
export interface Link {
  readonly from: string
  readonly to: string
  readonly kind: ManifestContribution["action"] | "opens" | "uses" | "requires"
  readonly contribution?: string
  readonly optional?: true
  readonly chosen?: true
}
/** `calls`: who a call can lead to next; `requirements`: who cannot run without whom. */
export interface Links {
  readonly nodes: readonly Node[]
  readonly links: readonly Link[]
  readonly calls: readonly { readonly from: string; readonly to: string }[]
  readonly requirements: readonly { readonly from: string; readonly to: string }[]
}
export type Picked = { readonly [target: string]: string }

interface Draft {
  readonly picked: ReadonlyMap<string, string>
  readonly opened: ReadonlyMap<string, ReadonlySet<Kind>>
  readonly nodes: Map<string, Node>
  readonly links: Map<string, Link>
  readonly calls: { from: string; to: string }[]
  readonly requirements: { from: string; to: string }[]
}
/** The plugin whose manifest refers to a target, and the plugins it requires. */
interface Referrer {
  readonly plugin: string
  readonly required: ReadonlySet<string>
}

const openedBy = (manifest: Manifest): readonly (readonly [Kind, string])[] => [
  ...manifest.opens.places.map(({ id }) => ["place", id] as const),
  ...manifest.opens.items.map(({ id }) => ["item", id] as const),
  ...manifest.opens.operations.map(({ id }) => ["operation", id] as const),
  ...manifest.opens.events.map(({ id }) => ["event", id] as const),
  ...manifest.state.map(({ id }) => ["state", id] as const),
]

const openedKinds = (manifests: readonly Manifest[]): ReadonlyMap<string, ReadonlySet<Kind>> => {
  const opened = new Map<string, Set<Kind>>()
  for (const [kind, id] of manifests.flatMap(openedBy)) {
    opened.set(id, (opened.get(id) ?? new Set()).add(kind))
  }
  return opened
}

const node = (draft: Draft, kind: Kind, target: string, missing = false): string => {
  const id = `${kind}:${target}`
  if (missing || !draft.nodes.has(id)) {
    draft.nodes.set(id, missing ? { id, kind, missing: true } : { id, kind })
  }
  return id
}

/** A node that a manifest refers to: missing when nobody opens it and it belongs to a required plugin. */
const referred = (draft: Draft, referrer: Referrer, kind: Kind, target: string): string => {
  const owner = target.split("/").slice(0, 2).join("/")
  const missing = kind !== "capability" && !draft.opened.has(target) && referrer.required.has(owner)
  return node(draft, kind, target, missing)
}

const link = (draft: Draft, value: Link): void => {
  const key = JSON.stringify([value.from, value.to, value.kind, value.contribution])
  const known = draft.links.get(key)
  // Of two equal links, the required one wins over the optional one.
  if (known === undefined || (known.optional === true && value.optional !== true)) {
    draft.links.set(key, Object.freeze(value))
  }
}

const useKind = (draft: Draft, target: string): Kind => {
  if (target.split("/").length === 2) {
    return "capability"
  }
  const kinds = draft.opened.get(target)
  return kinds?.has("state") === true && !kinds.has("operation") ? "state" : "operation"
}

const targetKind = (draft: Draft, { action, target, views }: ManifestContribution): Kind => {
  if (action === "add") {
    return "place"
  }
  if (action === "change" || (action === "replace" && (views?.length ?? 0) > 0)) {
    return "item"
  }
  return action === "observe" && draft.opened.get(target)?.has("event") === true ? "event" : "operation"
}

/** Links `from` to everything it uses and returns the targets. `host/settings` is not a link. */
const uses = (
  draft: Draft,
  referrer: Referrer,
  list: readonly NeedUse[],
  source: { readonly from: string; readonly contribution?: string },
): readonly string[] =>
  list
    .filter((use) => use.id !== "host/settings")
    .map((use) => {
      const to = referred(draft, referrer, useKind(draft, use.id), use.id)
      link(draft, { ...source, to, kind: "uses", ...(use.optional === true ? { optional: true as const } : {}) })
      return to
    })

const isChosen = (picked: Draft["picked"], { action, target, id }: ManifestContribution): boolean =>
  (action === "replace" && picked.get(target) === id) || (action === "handle" && picked.get(`${target}#handle`) === id)

const contribute = (draft: Draft, referrer: Referrer, contribution: ManifestContribution): void => {
  const { action, id, target } = contribution
  const from = `plugin:${referrer.plugin}`
  const to = referred(draft, referrer, targetKind(draft, contribution), target)
  const chosen = isChosen(draft.picked, contribution)
  link(draft, { from, to, kind: action, contribution: id, ...(chosen ? { chosen: true as const } : {}) })
  const used = uses(draft, referrer, contribution.uses, { from, contribution: id })
  // A call of an operation also runs its handlers and the chosen replacement.
  const runsInside = action === "handle" || (action === "replace" && chosen)
  for (const next of used) {
    draft.calls.push({ from, to: next })
    if (runsInside) {
      draft.calls.push({ from: to, to: next })
    }
  }
}

const addPlugin = (draft: Draft, manifest: Manifest): void => {
  const referrer = { plugin: manifest.id, required: new Set(manifest.requires.map(({ plugin }) => plugin)) }
  const from = node(draft, "plugin", manifest.id)
  for (const [kind, id] of openedBy(manifest)) {
    const to = node(draft, kind, id)
    if (kind !== "item") {
      link(draft, { from, to, kind: "opens" })
    }
  }
  for (const contribution of manifest.contributes) {
    contribute(draft, referrer, contribution)
  }
  for (const operation of manifest.opens.operations) {
    const source = `operation:${operation.id}`
    for (const next of uses(draft, referrer, operation.uses, { from: source })) {
      draft.calls.push({ from, to: next }, { from: source, to: next })
    }
  }
}

const addRequirements = (draft: Draft, active: ReadonlySet<string>, manifest: Manifest): void => {
  const from = `plugin:${manifest.id}`
  for (const { plugin, optional } of manifest.requires) {
    const to = node(draft, "plugin", plugin, !active.has(plugin))
    link(draft, { from, to, kind: "requires", ...(optional ? { optional: true as const } : {}) })
    if (!optional) {
      draft.requirements.push({ from, to })
    }
  }
}

/** The nodes and links of the active manifests, in the order in which they were read. */
export const linksOf = (manifests: readonly Manifest[], picked: Picked): Links => {
  const draft: Draft = {
    picked: new Map(Object.entries(picked)),
    opened: openedKinds(manifests),
    nodes: new Map(),
    links: new Map(),
    calls: [],
    requirements: [],
  }
  for (const manifest of manifests) {
    addPlugin(draft, manifest)
  }
  const active = new Set(manifests.map(({ id }) => id))
  for (const manifest of manifests) {
    addRequirements(draft, active, manifest)
  }
  const { calls, requirements } = draft
  const nodes = [...draft.nodes.values()].toSorted((left, right) => (left.id < right.id ? -1 : 1))
  return { nodes, links: [...draft.links.values()], calls, requirements }
}
