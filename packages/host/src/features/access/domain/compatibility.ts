import type { Manifest, NeedUse } from "@extension-foundation/core"

export interface UnmetNeed {
  readonly id: string
  readonly reason: "absent" | "incompatible"
  readonly optional: boolean
}

/** The one rule for a declared need: the application must offer the same contract under its ID. */
export function contractMiss(declared: string | undefined, offered: string | undefined): UnmetNeed["reason"] | undefined {
  if (declared === undefined || declared === offered) {
    return undefined
  }
  return offered === undefined ? "absent" : "incompatible"
}

/** What the uses of one manifest miss among the application capabilities offered with their current contracts. */
export function unmetNeeds(manifest: Manifest, uses: readonly NeedUse[], offered: ReadonlyMap<string, string>): readonly UnmetNeed[] {
  const contracts = new Map((manifest.needs ?? []).map((need) => [need.id, need.contract]))
  return uses.flatMap((use): readonly UnmetNeed[] => {
    // A need of two segments is a capability of the application; longer ids belong to plugins.
    if (use.id.split("/").length !== 2) {
      return []
    }
    const declared = contracts.get(use.id)
    const reason = contractMiss(declared, offered.get(use.id))
    return declared === undefined || reason === undefined
      ? []
      : [{ id: use.id, reason, optional: use.optional === true }]
  })
}
