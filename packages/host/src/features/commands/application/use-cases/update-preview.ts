import { gt } from "semver"
import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { Installation } from "../ports/records.ts"
import type { VersionPlanning } from "../ports/version-planning.ts"
import type { Reviewing } from "./review-install.ts"
import { previewPackage } from "./preview-package.ts"
import { readArea } from "./read-area.ts"

/** Computes the immutable update decision; reading it stages no data and grants no permission. */
export function updatePreview<Entry extends Item>(deps: Reviewing<Entry> & { readonly versionPreparation: VersionPlanning }, area: string,
  current: Installation, preview: Effect.Success<ReturnType<typeof previewPackage<Entry>>>) {
  return Effect.gen(function* () {
    const sources = deps.sources.installations
    const from = { manifest: yield* sources.manifest(area, current.digest), digest: current.digest, set: current.data }
    const to = { manifest: preview.manifest, digest: preview.digest, set: "review-target" }
    const later = current.later === undefined ? undefined : { manifest: yield* sources.manifest(area, current.later.digest), digest: current.later.digest, set: current.later.data }
    const data = deps.versionPreparation.plan({ from, to, ...(later === undefined ? {} : { later }) })
    const listing = yield* readArea(sources, area)
    return { from: current.version, downgrade: gt(current.version, preview.manifest.version), data, grown: preview.grown, waits: preview.waits,
      affected: deps.versionPreparation.affected(from.manifest, to.manifest, [...listing.manifests.values()].filter((manifest) => manifest.id !== current.key.plugin)),
    }
  })
}
