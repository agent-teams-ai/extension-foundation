import { satisfies } from "semver"

export interface Because {
  readonly reason: "missing" | "disabled" | "incompatible" | "failed" | "cycle" | "broken"
  readonly plugin: string
}
export interface Installed {
  readonly plugin: string
  readonly version: string
  readonly enabled: boolean
}
export interface Requirement {
  readonly plugin: string
  readonly range: string
  readonly optional: boolean
}
export interface Known {
  /** Records or manifests that cannot be read. */
  readonly broken: ReadonlySet<string>
  /** Plugins that did not start. */
  readonly failed: ReadonlySet<string>
}
export interface Selection {
  /** Required dependencies come before the plugins that need them. */
  readonly active: readonly string[]
  readonly inactive: ReadonlyMap<string, Because>
}

interface World {
  readonly installed: ReadonlyMap<string, Installed>
  readonly required: ReadonlyMap<string, readonly Requirement[]>
  readonly broken: ReadonlySet<string>
}

const smaller = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0)

const reaches = (world: World, from: string, to: string): boolean => {
  const seen = new Set<string>()
  const open = [from]
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    for (const { plugin } of world.required.get(next) ?? []) {
      if (plugin === to) {
        return true
      }
      if (!seen.has(plugin) && world.installed.get(plugin)?.enabled === true) {
        seen.add(plugin)
        open.push(plugin)
      }
    }
  }
  return false
}

/** Every member of a cycle of required dependencies, named by the smallest id of its cycle. */
const cycles = (world: World, members: readonly string[]): ReadonlyMap<string, Because> => {
  const found = new Map<string, Because>()
  for (const plugin of members.filter((entry) => reaches(world, entry, entry))) {
    const cycle = members.filter((other) => other === plugin || (reaches(world, plugin, other) && reaches(world, other, plugin)))
    found.set(plugin, { reason: "cycle", plugin: cycle.toSorted(smaller).at(0) ?? plugin })
  }
  return found
}

const initial = (world: World, failed: ReadonlySet<string>): Map<string, Because> => {
  const inactive = new Map<string, Because>()
  for (const { plugin, enabled } of world.installed.values()) {
    if (!enabled) {
      inactive.set(plugin, { reason: "disabled", plugin })
    } else if (failed.has(plugin)) {
      inactive.set(plugin, { reason: "failed", plugin })
    }
  }
  for (const plugin of world.broken) {
    inactive.set(plugin, { reason: "broken", plugin })
  }
  const enabled = [...world.installed.values()].filter((entry) => entry.enabled && !world.broken.has(entry.plugin))
  for (const [plugin, because] of cycles(world, enabled.map((entry) => entry.plugin))) {
    inactive.set(plugin, because)
  }
  return inactive
}

/** Why a required dependency keeps `plugin` out, or nothing. */
const blockedBy = (world: World, inactive: ReadonlyMap<string, Because>, needed: Requirement): Because | undefined => {
  const inherited = inactive.get(needed.plugin)
  if (inherited !== undefined) {
    return inherited
  }
  const dependency = world.installed.get(needed.plugin)
  if (dependency === undefined) {
    return { reason: "missing", plugin: needed.plugin }
  }
  return satisfies(dependency.version, needed.range) ? undefined : { reason: "incompatible", plugin: needed.plugin }
}

// One round removes everyone whose own dependency is already out: the reason is the nearest one.
const round = (world: World, inactive: ReadonlyMap<string, Because>, members: readonly string[]) => {
  const removed = new Map<string, Because>()
  for (const plugin of members) {
    const reasons = (world.required.get(plugin) ?? [])
      .map((needed) => blockedBy(world, inactive, needed))
      .filter((because) => because !== undefined)
    const first = reasons.toSorted((left, right) => smaller(left.plugin, right.plugin)).at(0)
    if (first !== undefined) {
      removed.set(plugin, first)
    }
  }
  return removed
}

const inOrder = (world: World, members: ReadonlySet<string>): readonly string[] => {
  const ordered = new Set<string>()
  const place = (plugin: string): void => {
    if (ordered.has(plugin) || !members.has(plugin)) {
      return
    }
    for (const needed of [...(world.required.get(plugin) ?? [])].toSorted((a, b) => smaller(a.plugin, b.plugin))) {
      place(needed.plugin)
    }
    ordered.add(plugin)
  }
  for (const plugin of [...members].toSorted(smaller)) {
    place(plugin)
  }
  return [...ordered]
}

/** All enabled plugins, without those whose required dependency is missing, off or outside its range. */
export function selectActive(
  installed: readonly Installed[],
  requirements: ReadonlyMap<string, readonly Requirement[]>,
  known: Known,
): Selection {
  const world: World = {
    installed: new Map(installed.map((entry) => [entry.plugin, entry])),
    required: new Map([...requirements].map(([plugin, list]) => [plugin, list.filter((entry) => !entry.optional)])),
    broken: known.broken,
  }
  const inactive = initial(world, known.failed)
  let members = [...world.installed.keys()].filter((plugin) => !inactive.has(plugin)).toSorted(smaller)
  for (let removed = round(world, inactive, members); removed.size > 0; removed = round(world, inactive, members)) {
    for (const [plugin, because] of removed) {
      inactive.set(plugin, because)
    }
    members = members.filter((plugin) => !removed.has(plugin))
  }
  return { active: inOrder(world, new Set(members)), inactive }
}
