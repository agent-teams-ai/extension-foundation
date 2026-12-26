import { Effect } from "effect"
import { missingOf } from "../../domain/missing.ts"
import type { Capabilities, Installations, Packages } from "../ports/records.ts"
import { arriving } from "../records/needs.ts"
import { openSource } from "../records/open-source.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Item, Names, Summary } from "../ports/permissions.ts"
import { readArea } from "./read-area.ts"

export interface Sources {
  readonly installations: Installations
  readonly packages: Packages
  readonly capabilities: Capabilities
}

/** Opens the package and says what installing it would meet. Nothing is written. */
export function previewPackage<Entry extends Item>(
  sources: Sources,
  { state, names, summary }: { readonly state: AreaState; readonly names: Names; readonly summary: Summary<Entry> },
  source: string,
) {
  return Effect.gen(function* () {
    const { installations, packages, capabilities } = sources
    const { area } = state
    const { digest, manifest } = yield* openSource(packages, source)
    const listing = yield* readArea(installations, area)
    const readable = listing.items.filter((item) => !listing.broken.has(item.key.plugin))
    const versions = new Map(readable.map((item) => [item.key.plugin, item.version]))
    const contracts = new Map(capabilities.list().map((entry) => [entry.id, entry.contract]))
    const existing = listing.items.find((item) => item.key.plugin === manifest.id)
    const next = arriving(names, state, manifest)
    const installation = {
      key: { area, plugin: manifest.id }, revision: 0, version: manifest.version, digest, source, enabled: true,
      runsAs: { kind: "person", id: "" },
    } as const
    const planned = [...state.active, { installation, manifest: next.manifest }]
    return {
      source,
      digest,
      manifest,
      missing: missingOf(manifest, versions, contracts),
      problems: next.problems,
      permissions: summary.of(planned, state.choices).get(manifest.id) ?? [],
      ...(existing === undefined ? {} : { replaces: { version: existing.version, revision: existing.revision } }),
    }
  })
}
