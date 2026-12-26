import type { DescribedCapability, Manifest, NeedUse } from "@extension-foundation/core"

/** A new name that takes over an old one. `plugin` is absent for a capability of the application. */
export interface Claim { readonly id: string; readonly old: string; readonly plugin?: string }

export interface Renames {
  readonly rename: (id: string) => string
  /** Claims of an old name that still exists, or that two definitions make. */
  readonly taken: readonly Claim[]
}

/** One manifest for each plugin: the later one replaces an earlier one of the same plugin. */
export const onePerPlugin = (manifests: readonly Manifest[]): readonly Manifest[] =>
  [...new Map(manifests.map((manifest) => [manifest.id, manifest])).values()]

const openedBy = ({ opens, state }: Manifest): readonly { readonly id: string; readonly renamedFrom?: readonly string[] }[] => [
  ...opens.places, ...opens.items, ...opens.operations, ...opens.events,
  ...state.filter((entry) => entry.allow.includes("read")),
]

export function renamesOf(capabilities: readonly DescribedCapability[], manifests: readonly Manifest[]): Renames {
  const definitions = [
    ...capabilities.map((capability) => ({ definition: capability, owner: {} })),
    ...manifests.flatMap((manifest) => openedBy(manifest).map((definition) => ({ definition, owner: { plugin: manifest.id } }))),
  ]
  const existing = new Set(definitions.map(({ definition }) => definition.id))
  const claims: readonly Claim[] = definitions.flatMap(({ definition: { id, renamedFrom = [] }, owner }) =>
    renamedFrom.filter((old) => old !== id).map((old) => ({ id, old, ...owner })))
  const claimers = new Map<string, Set<string>>()
  for (const { old, id } of claims) {
    claimers.set(old, (claimers.get(old) ?? new Set()).add(id))
  }
  const isTaken = (old: string): boolean => existing.has(old) || (claimers.get(old)?.size ?? 0) > 1
  const current = new Map(claims.filter(({ old }) => !isTaken(old)).map(({ old, id }) => [old, id]))
  return { rename: (id) => current.get(id) ?? id, taken: claims.filter(({ old }) => isTaken(old)) }
}

/** A copy in which every reference has the current name; the given manifest is shared and stays as it is. */
export function withCurrentNames(manifest: Manifest, rename: Renames["rename"]): Manifest {
  const uses = (list: readonly NeedUse[]): readonly NeedUse[] => list.map((use) => ({ ...use, id: rename(use.id) }))
  const { contributes, needs, opens } = manifest
  return {
    ...manifest,
    contributes: contributes.map((entry) => ({ ...entry, target: rename(entry.target), uses: uses(entry.uses) })),
    needs: needs.map((need) => ({ ...need, id: rename(need.id) })),
    opens: {
      ...opens,
      items: opens.items.map((item) => ({ ...item, place: rename(item.place) })),
      operations: opens.operations.map((operation) => ({ ...operation, uses: uses(operation.uses) })),
    },
  }
}
