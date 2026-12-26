import { Effect } from "effect"
import { missingOf } from "../../domain/missing.ts"
import type { Capabilities, Installations, Packages } from "../ports/records.ts"
import { openSource } from "../records/open-source.ts"
import { readArea } from "./read-area.ts"

export interface Sources {
  readonly installations: Installations
  readonly packages: Packages
  readonly capabilities: Capabilities
}

/** Opens the package and says what installing it would meet. Nothing is written. */
export function previewPackage(sources: Sources, area: string, source: string) {
  return Effect.gen(function* () {
    const { installations, packages, capabilities } = sources
    const { digest, manifest } = yield* openSource(packages, source)
    const listing = yield* readArea(installations, area)
    const readable = listing.items.filter((item) => !listing.broken.has(item.key.plugin))
    const versions = new Map(readable.map((item) => [item.key.plugin, item.version]))
    const contracts = new Map(capabilities.list().map((entry) => [entry.id, entry.contract]))
    const existing = listing.items.find((item) => item.key.plugin === manifest.id)
    return {
      source,
      digest,
      manifest,
      missing: missingOf(manifest, versions, contracts),
      ...(existing === undefined ? {} : { replaces: { version: existing.version, revision: existing.revision } }),
    }
  })
}
