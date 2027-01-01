import type { Manifest, ManifestContribution } from "./types.ts"

/** A collection target is admitted only for the exact owner contract described by the author. */
export function matchesCollectionTarget(entry: ManifestContribution, needs: Manifest["needs"], owner: { readonly id: string; readonly contract: string }): boolean {
  const matching = needs.filter((need) => need.id === owner.id)
  return entry.target === owner.id && entry.action === "collect" && matching.length === 1 &&
    matching.at(0)?.optional !== true && matching.at(0)?.contract === owner.contract
}
