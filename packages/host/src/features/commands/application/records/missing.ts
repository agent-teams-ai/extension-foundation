import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { satisfies } from "semver"
import { unmetNeeds } from "@extension-foundation/core"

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
  const lacking = manifest.needs.flatMap((need): readonly Absent[] =>
    unmetNeeds(manifest, [{ id: need.id, ...(need.optional === true ? { optional: true as const } : {}) }], capabilities)
      .map((missing): Absent => ({ kind: "capability", id: missing.id, reason: missing.reason, optional: missing.optional })))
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

/** What one contribution needs that the current application capabilities do not satisfy; it is withheld, the plugin stays. */
export function withheldOf(
  manifest: Manifest,
  contribution: ManifestContribution,
  capabilities: ReadonlyMap<string, string>,
): readonly Absent[] {
  return unmetNeeds(manifest, contribution.uses, capabilities)
    .filter((missing) => !missing.optional)
    .map((missing): Absent => ({ kind: "capability", id: missing.id, reason: missing.reason, optional: false }))
}
