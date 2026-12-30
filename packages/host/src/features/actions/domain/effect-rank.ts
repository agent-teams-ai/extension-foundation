import type { EffectKind, NeedUse } from "@extension-foundation/core"
import type { Participant, PlannedOperation } from "./participants.ts"

const order: readonly EffectKind[] = ["read", "change", "send", "run"]

const highest = (effects: readonly EffectKind[]): EffectKind =>
  effects.reduce((top, effect) => (order.indexOf(effect) > order.indexOf(top) ? effect : top), "read")

// The settings of a plugin are declared as a use but are no capability.
export const SETTINGS = "host/settings"

export interface EffectSources {
  readonly operations: ReadonlyMap<string, PlannedOperation>
  readonly observers?: ReadonlyMap<string, readonly Participant[]>
  readonly capability: (id: string) => EffectKind | undefined
}

export type Importance = "ordinary" | "important"
export interface ImportanceSources {
  readonly operations: ReadonlyMap<string, PlannedOperation>
  /** `important` for a capability that says nothing, and for one nobody described. */
  readonly capability: (id: string) => Importance
}

const usedBy = ({ declared, handler, replacement }: PlannedOperation): readonly NeedUse[] => [
  ...declared.uses,
  ...(handler?.uses ?? []),
  ...(replacement?.uses ?? []),
]

/** The largest effect the operation can have: its own needs and those of who answers it. */
export function effectOf(id: string, sources: EffectSources, visited: Set<string> = new Set()): EffectKind {
  const operation = sources.operations.get(id)
  if (operation === undefined) {
    return "read"
  }
  visited.add(id)
  const { readOnly, raise } = operation.declared
  const inner = usedBy(operation).map((use): EffectKind => {
    if (use.id === SETTINGS) {return "read"}
    if (use.id.split("/").length === 2) {return sources.capability(use.id) ?? "run"}
    return visited.has(use.id) ? "read" : effectOf(use.id, sources, visited)
  })
  return highest([readOnly === true ? "read" : "change", raise?.effect ?? "read", ...inner])
}

/** The effect of each declared need, independently of the owner operation. */
export function effectOfUses(uses: readonly NeedUse[], sources: EffectSources, visited: Set<string> = new Set()): EffectKind {
  return highest(uses.map((use): EffectKind => {
    if (use.id === SETTINGS) {return "read"}
    if (use.id.split("/").length === 2) {return sources.capability(use.id) ?? "run"}
    const operation = sources.operations.get(use.id)
    if (operation === undefined || visited.has(use.id)) {return "run"}
    const next = new Set(visited)
    next.add(use.id)
    // These actions can own state independently of the answered operation.
    // Until their complete execution is proven read-only, fail closed.
    if (operation.checks.length > 0 || operation.wraps.length > 0 || operation.collects.length > 0 ||
        (sources.observers?.get(use.id)?.length ?? 0) > 0) {return "run"}
    return highest([operation.declared.readOnly === true ? "read" : "change", operation.declared.raise?.effect ?? "read",
      effectOfUses(usedBy(operation), sources, next)])
  }))
}

/** Important when the operation says so, or anything it needs, through inner operations, is. */
export function importanceOf(id: string, sources: ImportanceSources, visited: Set<string> = new Set()): Importance {
  const operation = sources.operations.get(id)
  if (operation === undefined) {
    return "ordinary"
  }
  visited.add(id)
  const inner = usedBy(operation).some((use) => {
    if (use.id === SETTINGS) {
      return false
    }
    if (use.id.split("/").length === 2) {
      return sources.capability(use.id) === "important"
    }
    return !visited.has(use.id) && importanceOf(use.id, sources, visited) === "important"
  })
  return inner || operation.declared.raise?.importance === "important" ? "important" : "ordinary"
}
