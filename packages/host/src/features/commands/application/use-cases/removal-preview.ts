import { Effect } from "effect"
import type { Selection } from "../ports/records.ts"
import type { ArchiveCleanupPorts } from "../ports/retention.ts"
import type { Sources } from "../ports/preview.ts"
import type { Guarding } from "../records/guard.ts"
import { refuse } from "../records/guard.ts"
import { readArea } from "./read-area.ts"
import { selectActive } from "../../domain/select-active.ts"

export interface RemovalReviewing extends Guarding {
  readonly selection: Selection
  readonly archive: ArchiveCleanupPorts["archive"]
  readonly sources: Sources
}

export const removalPreview = (deps: RemovalReviewing, area: string, plugin: string) => Effect.gen(function* () {
  const slot = yield* deps.selection.observe({ area, plugin }), current = slot.installation
  if (current === undefined) {return yield* refuse(deps, "not-found")}
  const archive = yield* deps.archive.get(current.key)
  if (archive?.deleting !== undefined) {return yield* refuse(deps, "deletion-in-progress")}
  if (archive !== undefined && (archive.installationId !== current.installationId || archive.digest !== current.digest || archive.data !== current.data ||
    archive.version !== current.version || archive.source !== current.source || archive.generation !== current.generation)) {return yield* refuse(deps, "kept-data")}
  const listing = yield* readArea(deps.sources.installations, area)
  const selected = selectActive(listing.items.filter(one => one.key.plugin !== plugin).map(one => ({ plugin: one.key.plugin, version: one.version, enabled: one.enabled })),
    new Map([...listing.manifests].map(([id, manifest]) => [id, manifest.requires])), { broken: listing.broken, failed: new Set<string>() })
  return { slot, current, archive, display: { plugin, version: current.version, choices: archive === undefined ? ["keep", "delete"] as const : ["keep"] as const,
    waits: [...selected.inactive].map(([id, because]) => ({ plugin: id, because })), keeps: ["ordinary-data", "settings"] as const,
    alwaysRemoves: ["tokens", "grants"] as const } }
})
