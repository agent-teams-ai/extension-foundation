import type { Joined } from "./sources.ts"

export type Flow = {
  readonly kind: "flow"
  readonly target: string
  readonly reads: readonly string[]
  readonly sends: readonly string[]
}

// The targets through which the plugin sends by itself, and what goes where through each.
const targetsOf = (own: Joined, joined: ReadonlyMap<string, Joined>): ReadonlyMap<string, ReadonlySet<string>> => {
  const targets = new Map<string, Set<string>>()
  const add = (target: string, sends: Iterable<string>): void => {
    const known = targets.get(target) ?? new Set<string>()
    for (const value of sends) {
      known.add(value)
    }
    targets.set(target, known)
  }
  for (const id of [...own.sendingCapabilities, ...own.everyone]) {
    add(id, [id])
  }
  for (const [operation, plugins] of [...own.calls, ...own.wraps]) {
    const sends = [...plugins].flatMap((plugin) => [...(joined.get(plugin)?.sends ?? [])])
    if (sends.length > 0) {
      add(operation, sends)
    }
  }
  return targets
}

/** The pairs "reads this, sends there" of each plugin, one item for each target. */
export function flowsOf(joined: ReadonlyMap<string, Joined>): ReadonlyMap<string, readonly Flow[]> {
  return new Map([...joined].map(([plugin, own]) => {
    const flows = [...targetsOf(own, joined)].flatMap(([target, sends]): readonly Flow[] => {
      const reads = [...own.reads].filter((read) => read !== target).toSorted()
      return reads.length === 0 ? [] : [{ kind: "flow", target, reads, sends: [...sends].toSorted() }]
    })
    return [plugin, flows]
  }))
}
