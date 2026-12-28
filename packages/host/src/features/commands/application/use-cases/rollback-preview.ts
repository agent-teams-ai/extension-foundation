import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import { refuse } from "../records/guard.ts"
import type { Reviewing } from "./review-install.ts"
import { previewManifest } from "./preview-manifest.ts"
import { readArea } from "./read-area.ts"

/** Previous artifact/data identities come only from canonical retention, not a source URL or page. */
export function rollbackPreview<Entry extends Item>(deps: Reviewing<Entry>, state: AreaState, plugin: string) {
  return Effect.gen(function* () {
    const slot = yield* deps.selection.observe({ area: state.area, plugin }), current = slot.installation
    if (current === undefined) {return yield* refuse(deps, "not-found")}
    const archived = yield* deps.archive.get(current.key)
    if (archived !== undefined && archived.installationId !== current.installationId) {return yield* refuse(deps, "cleanup-pending")}
    const previous = current.previous
    if (previous === undefined) {return yield* refuse(deps, "rollback-unavailable")}
    const manifest = yield* deps.sources.installations.manifest(state.area, previous.digest)
    const preview = yield* previewManifest(deps.sources, { state, names: deps.neighbours.names, summary: deps.neighbours.summary },
      { source: previous.source, digest: previous.digest, manifest })
    const from = { manifest: yield* deps.sources.installations.manifest(state.area, current.digest), digest: current.digest, set: current.data }
    const to = { manifest, digest: previous.digest, set: "review-target" }
    const oneWay = current.digest === previous.digest ? [] : yield* deps.versionPreparation.oneWay({ key: current.key, from, to, before: previous.data })
    const choices: ("keep" | "before-update")[] = []
    if (oneWay.length === 0) {choices.push("keep")}
    if (previous.data !== current.data) {choices.push("before-update")}
    if (choices.length === 0) {return yield* refuse(deps, "rollback-unavailable")}
    const listing = yield* readArea(deps.sources.installations, state.area)
    const rollback = { from: current.version, to: previous.version, updatedAt: previous.at, choices, oneWay, drops: deps.versionPreparation.plan({ from, to }).drops,
      affected: deps.versionPreparation.affected(from.manifest, manifest, [...listing.manifests.values()].filter(value => value.id !== plugin)) }
    return { slot, current, preview, from, previous, rollback }
  })
}
