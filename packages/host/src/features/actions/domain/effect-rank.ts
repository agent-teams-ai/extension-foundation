import type { EffectKind, NeedUse } from "@extension-foundation/core"
import type { PlannedOperation } from "./participants.ts"

const order: readonly EffectKind[] = ["read", "change", "send", "run"]

const highest = (effects: readonly EffectKind[]): EffectKind =>
  effects.reduce((top, effect) => (order.indexOf(effect) > order.indexOf(top) ? effect : top), "read")

// The settings of a plugin are declared as a use but are no capability.
const SETTINGS = "host/settings"

export interface EffectSources {
  readonly operations: ReadonlyMap<string, PlannedOperation>
  readonly capability: (id: string) => EffectKind | undefined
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
    if (use.id === SETTINGS) {
      return "read"
    }
    if (use.id.split("/").length === 2) {
      return sources.capability(use.id) ?? "run"
    }
    return visited.has(use.id) ? "read" : effectOf(use.id, sources, visited)
  })
  return highest([readOnly === true ? "read" : "change", raise?.effect ?? "read", ...inner])
}
