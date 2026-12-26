export interface Flow {
  readonly target: string
  readonly reads: readonly string[]
  readonly sends: readonly string[]
}
export type Flows = ReadonlyMap<string, readonly Flow[]>

/** The flow items of every plugin, as the decision takes them. */
export function flowsOf(
  items: ReadonlyMap<string, readonly { readonly kind: string; readonly target?: string; readonly reads?: readonly string[]; readonly sends?: readonly string[] }[]>,
): Flows {
  return new Map([...items].map(([plugin, entries]) => [
    plugin,
    entries.flatMap(({ kind, target, reads, sends }) =>
      kind === "flow" && target !== undefined && reads !== undefined && sends !== undefined
        ? [{ target, reads, sends }]
        : []),
  ]))
}

/** Both sets at once: between two plans, a path of either one stays guarded. */
export function bothFlows(first: Flows, second: Flows): Flows {
  return new Map([...new Set([...first.keys(), ...second.keys()])].map((plugin) =>
    [plugin, [...(first.get(plugin) ?? []), ...(second.get(plugin) ?? [])]]))
}
