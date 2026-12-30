import { Clock, Effect } from "effect"
import { gt, parse, valid } from "semver"
export interface Installed { readonly installationId: string; readonly generationId: string; readonly key: { readonly area: string; readonly plugin: string }; readonly version: string; readonly source: string }
export interface Version { readonly version: string; readonly reference: string; readonly at: number }
export interface Current { readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Installed[] }, unknown> }
export interface Listing { readonly versions: (source: string, signal: AbortSignal) => Effect.Effect<readonly Version[], unknown> }
const choose = (installed: string, versions: readonly Version[], now: number) => {
  const current = parse(installed)
  if (current === null) {return}
  return versions.filter((item) => {
    const candidate = parse(item.version)
    return valid(item.version) === item.version && candidate !== null && gt(candidate, current) &&
      Number.isFinite(item.at) && item.at <= now - 86400000 &&
      (candidate.prerelease.length === 0 || (current.prerelease.length > 0 &&
        candidate.major === current.major && candidate.minor === current.minor && candidate.patch === current.patch))
  }).toSorted((a, b) => gt(a.version, b.version) ? -1 : gt(b.version, a.version) ? 1 : a.reference.localeCompare(b.reference)).at(0)
}
export const findNewer = (listing: Listing, current: Current, installed: readonly Installed[]) => Effect.gen(function*() {
  const results = yield* Effect.forEach(installed, (item) => Effect.gen(function*() {
    const versions = yield* listing.versions(item.source, new AbortController().signal)
    const selected = choose(item.version, versions, yield* Clock.currentTimeMillis)
    return { plugin: item.key.plugin, installation: item, selected }
  }).pipe(
    Effect.timeoutOrElse({ duration: "15 seconds", orElse: () => Effect.fail("timeout") }),
    Effect.match({ onFailure: () => ({ plugin: item.key.plugin, failed: true as const }), onSuccess: (value) => value }),
  ), { concurrency: 4 })
  // Read each authoritative area snapshot only after every metadata sibling settles.
  const snapshots = yield* Effect.forEach([...new Set(installed.map((i) => i.key.area))], (area) =>
    current.list(area).pipe(
      Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.fail("timeout") }),
      Effect.match({ onFailure: () => ({ area, items: undefined }), onSuccess: ({ items }) => ({ area, items }) }),
    ))
  const fresh = results.filter((result) => {
    if (!("installation" in result)) {return false}
    const original = result.installation
    const latest = snapshots.find((snapshot) => snapshot.area === original.key.area)?.items
      ?.find((i) => i.key.plugin === original.key.plugin)
    return latest !== undefined && latest.installationId === original.installationId &&
      latest.generationId === original.generationId && latest.version === original.version && latest.source === original.source
  })
  return {
    items: fresh.flatMap((item) => "selected" in item && item.selected !== undefined
      ? [{ plugin: item.plugin, version: item.selected.version, source: item.selected.reference, at: item.selected.at }] : []),
    failed: [...new Set([
      ...results.filter((item) => "failed" in item).map((item) => item.plugin),
      ...installed.filter((i) => snapshots.some((s) => s.area === i.key.area && s.items === undefined)).map((i) => i.key.plugin),
    ])].toSorted(),
  }
})
