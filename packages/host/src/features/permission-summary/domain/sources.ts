import type { EffectKind, Manifest, ManifestAction, NeedUse } from "@extension-foundation/core"

export type Importance = "ordinary" | "important"

/** Who answers each operation, as the plan of the actions picked it. */
export interface AnsweringPlan {
  readonly operations: ReadonlyMap<string, {
    readonly declared: { readonly readOnly?: true }
    readonly handler?: { readonly plugin: string }
    readonly replacement?: { readonly plugin: string }
  }>
}

export interface Facts {
  readonly targets: readonly {
    readonly id: string
    readonly plugin?: string
    readonly effect: EffectKind
    readonly importance: Importance
  }[]
  /** `uses`: what the code of the contribution really gets. */
  readonly contributions: readonly {
    readonly caller: { readonly plugin: string; readonly contribution: string }
    readonly action: ManifestAction
    readonly target: string
    readonly uses: readonly NeedUse[]
  }[]
}

export interface Sources {
  readonly manifests: readonly Manifest[]
  readonly plan: AnsweringPlan
  readonly facts: Facts
  readonly capabilities: ReadonlyMap<string, Capability>
}

/** `parts`: a group. */
export interface Capability {
  readonly effect: EffectKind
  readonly importance?: Importance
  readonly parts?: readonly string[]
}

/** What one plugin reads and sends, and the targets through which it sends by itself. */
export interface Joined {
  readonly reads: ReadonlySet<string>
  readonly sends: ReadonlySet<string>
  readonly sendingCapabilities: ReadonlySet<string>
  /** Operation it calls, and the other plugins that own or answer it. */
  readonly calls: ReadonlyMap<string, ReadonlySet<string>>
  readonly wraps: ReadonlySet<string>
  readonly everyone: ReadonlySet<string>
}

// The settings of a plugin are declared as a use but are no capability.
export const SETTINGS = "host/settings"
export const isCapability = (id: string): boolean => id.split("/").length === 2
const TAKING_PART: ReadonlySet<ManifestAction> = new Set(["check", "wrap", "observe", "handle", "replace"])
const sending = (effect: EffectKind | undefined): boolean => effect === "send" || effect === "run"

interface World extends Sources {
  readonly owners: ReadonlyMap<string, string>
  readonly effects: ReadonlyMap<string, EffectKind>
  /** State ID and its plugin. */
  readonly states: ReadonlyMap<string, string>
  readonly objectEvents: ReadonlySet<string>
}

const worldOf = (sources: Sources): World => ({
  ...sources,
  owners: new Map(sources.manifests.flatMap((m) => m.opens.operations.map(({ id }) => [id, m.id]))),
  effects: new Map(sources.facts.targets.map(({ id, effect }) => [id, effect])),
  states: new Map(sources.manifests.flatMap((m) => m.state.map(({ id }) => [id, m.id]))),
  objectEvents: new Set(sources.manifests.flatMap((m) => m.opens.events.filter((e) => e.object !== undefined).map(({ id }) => id))),
})

// What the code of the contributions really gets, and what the operations declare.
const usedBy = (world: World, manifest: Manifest): ReadonlySet<string> => {
  const own = world.facts.contributions.filter(({ caller }) => caller.plugin === manifest.id)
  const written = [...own, ...manifest.opens.operations].flatMap(({ uses }) => uses)
  return new Set(written.map(({ id }) => id).filter((id) => id !== SETTINGS))
}

// An unanswered operation adds nothing; its owner and whoever answers it join the caller.
const joinedPlugins = (world: World, operation: string, caller: string): ReadonlySet<string> => {
  const planned = world.plan.operations.get(operation)
  if (planned === undefined || (planned.handler === undefined && planned.replacement === undefined)) {
    return new Set()
  }
  const all = [world.owners.get(operation), planned.handler?.plugin, planned.replacement?.plugin]
  return new Set(all.filter((plugin): plugin is string => plugin !== undefined && plugin !== caller))
}

const gather = (world: World, manifest: Manifest) => {
  const used = [...usedBy(world, manifest)]
  const capabilities = used.filter(isCapability)
  const effectOfCapability = (id: string): EffectKind => world.capabilities.get(id)?.effect ?? "run"
  // A group does what each of its parts does: its own effect alone would hide a reading part.
  const partsOf = (id: string): readonly string[] => world.capabilities.get(id)?.parts ?? []
  const foreign = manifest.contributes.filter(({ action, target }) =>
    TAKING_PART.has(action) && world.plan.operations.has(target) && world.owners.get(target) !== manifest.id)
  const wraps = new Set(foreign.filter((c) => c.action === "wrap" && sending(world.effects.get(c.target))).map((c) => c.target))
  const sendingCapabilities = new Set(capabilities.filter((id) =>
    [id, ...partsOf(id)].some((member) => sending(effectOfCapability(member)))))
  const everyone = new Set(manifest.state.filter((entry) => entry.for === "everyone").map(({ id }) => id))
  const reads = new Set([
    ...capabilities.flatMap((id) => [id, ...partsOf(id)]).filter((id) => effectOfCapability(id) === "read"),
    ...used.filter((id) => (world.states.get(id) ?? manifest.id) !== manifest.id),
    ...manifest.contributes.filter((c) => c.action === "observe" && world.objectEvents.has(c.target)).map((c) => c.target),
    ...foreign.map(({ target }) => target),
  ])
  const calls = new Map(used.filter((id) => world.plan.operations.has(id))
    .map((id) => [id, joinedPlugins(world, id, manifest.id)]))
  return { reads, sends: new Set([...sendingCapabilities, ...wraps, ...everyone]), sendingCapabilities, calls, wraps, everyone }
}

const addAll = (into: Set<string>, from: ReadonlySet<string>): boolean => {
  const before = into.size
  for (const value of from) {
    into.add(value)
  }
  return into.size > before
}

/** Sets only grow, so repeated passes end; a result does not depend on the order, also in a cycle of calls. */
export function joinedSources(sources: Sources): ReadonlyMap<string, Joined> {
  const world = worldOf(sources)
  const joined = new Map(sources.manifests.map((manifest) => [manifest.id, gather(world, manifest)]))
  const links = [...joined.values()].flatMap((own) =>
    [...own.calls.values()].flatMap((plugins) => [...plugins].map((plugin) => [own, joined.get(plugin)] as const)))
  let grown = true
  while (grown) {
    grown = false
    for (const [own, other] of links) {
      if (other !== undefined) {
        const reads = addAll(own.reads, other.reads)
        const sends = addAll(own.sends, other.sends)
        grown = grown || reads || sends
      }
    }
  }
  return joined
}
