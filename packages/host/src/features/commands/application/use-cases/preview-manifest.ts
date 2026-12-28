import { selectActive } from "../../domain/select-active.ts"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { missingOf } from "../../domain/missing.ts"
import { arriving } from "../records/needs.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Item, Names, Summary } from "../ports/permissions.ts"
import type { Sources } from "../ports/preview.ts"
import { readArea } from "./read-area.ts"

/** A retained artifact uses its canonical stored manifest, never a possibly changed source URL. */
export function previewManifest<Entry extends Item>(sources: Sources,
  { state, names, summary }: { readonly state: AreaState; readonly names: Names; readonly summary: Summary<Entry> },
  artifact: { readonly source: string; readonly digest: string; readonly manifest: Manifest }) {
  return Effect.gen(function* () {
    const { installations, capabilities } = sources
    const { area } = state
    const { digest, manifest, source } = artifact
    const listing = yield* readArea(installations, area)
    const readable = listing.items.filter((item) => !listing.broken.has(item.key.plugin))
    const versions = new Map(readable.map((item) => [item.key.plugin, item.version]))
    const contracts = new Map(capabilities.list().map((entry) => [entry.id, entry.contract]))
    const existing = listing.items.find((item) => item.key.plugin === manifest.id)
    const next = arriving(names, state, manifest)
    const installation = {
      // Descriptive preview facts only, never an admitted installation or execution identity.
      domainId: "preview", generationSequence: 0, installationId: "preview", generationId: "preview", headRevision: "preview", basis: "preview", data: "preview", generation: 1,
      key: { area, plugin: manifest.id }, revision: 0, version: manifest.version, digest, source, enabled: existing?.enabled ?? true,
      runsAs: { kind: "person", id: "" },
    } as const
    const items = [...listing.items.filter((item) => item.key.plugin !== manifest.id), installation]
    const available = new Map(listing.manifests).set(manifest.id, manifest)
    const selection = selectActive(items.map((item) => ({ plugin: item.key.plugin, version: item.version, enabled: item.enabled })),
      new Map([...available].map(([id, value]) => [id, value.requires])), { broken: listing.broken, failed: new Set(state.failed.keys()) })
    const selected = selection.active.flatMap((id) => {
      const found = available.get(id), value = items.find((item) => item.key.plugin === id)
      return found === undefined || value === undefined ? [] : [{ installation: value, manifest: found }]
    })
    const current = names.current(selected.map((entry) => entry.manifest)).manifests
    const planned = selected.map((entry, index) => ({ ...entry, manifest: current.at(index) ?? entry.manifest }))
    const before = summary.of(state.active, state.choices), after = summary.of(planned, state.choices)
    const grown = [...after].flatMap(([plugin, entries]) => {
      const previous = new Set((before.get(plugin) ?? []).map((item) => JSON.stringify(item)))
      const added = entries.filter((item) => !previous.has(JSON.stringify(item)))
      return added.length === 0 ? [] : [{ plugin, items: added }]
    })
    return {
      source,
      digest,
      manifest,
      missing: missingOf(manifest, versions, contracts),
      problems: next.problems,
      permissions: after.get(manifest.id) ?? [],
      grown,
      waits: [...selection.inactive].map(([plugin, because]) => ({ plugin, because })),
      ...(existing === undefined ? {} : { replaces: { version: existing.version, revision: existing.revision } }),
    }
  })
}
