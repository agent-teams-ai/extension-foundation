import type { Manifest } from "@extension-foundation/core"
import { satisfies } from "semver"

export interface Absent {
  readonly kind: "plugin" | "capability"
  readonly id: string
  readonly reason: "absent" | "incompatible"
  readonly optional: boolean
}

/** What the manifest needs that is not there. A missing entry does not forbid installation. */
export function missingOf(
  manifest: Manifest,
  versions: ReadonlyMap<string, string>,
  capabilities: ReadonlyMap<string, string>,
): readonly Absent[] {
  // A need of two segments is a capability of the application; longer ids belong to plugins.
  const needed = manifest.needs.filter((need) => need.id.split("/").length === 2)
  const lacking = needed.flatMap((need): readonly Absent[] => {
    const contract = capabilities.get(need.id)
    return contract === need.contract
      ? []
      : [{ kind: "capability", id: need.id, reason: contract === undefined ? "absent" : "incompatible", optional: need.optional === true }]
  })
  const plugins = manifest.requires.flatMap((required): readonly Absent[] => {
    const version = versions.get(required.plugin)
    if (version !== undefined && satisfies(version, required.range)) {
      return []
    }
    const reason = version === undefined ? "absent" : "incompatible"
    return [{ kind: "plugin", id: required.plugin, reason, optional: required.optional }]
  })
  return [...lacking, ...plugins]
}
