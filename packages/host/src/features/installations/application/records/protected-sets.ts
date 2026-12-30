import { installationVersions } from "./installation-versions.ts"
import { Effect } from "effect"
import { parseArchive } from "../../domain/archive-record.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import type { InstallationCustody } from "../ports/custody.ts"
import type { InstallationSlot, PluginKey } from "../ports/installation.ts"
import { corruptRecord, listRecords, readRecord } from "./access.ts"
import type { Records } from "./access.ts"

export const protectedSets = (records: Records, key: PluginKey, includeCleanup = true) => Effect.gen(function* () {
  const at = recordKey(key.area, key.plugin)
  const sets = new Map<string, string>()
  const stored = yield* readRecord(records, "installation", at)
  if (stored !== undefined) {
    const versions = installationVersions(stored.value, includeCleanup)
    if (versions === undefined) { return yield* corruptRecord(records, "installation", at) }
    for (const version of versions) { sets.set(version.data, version.digest) }
  }
  const archived = yield* readRecord(records, "archive", at)
  if (archived !== undefined) {
    const archive = parseArchive(archived.value)
    if (archive === undefined) {
      return yield* corruptRecord(records, "archive", at)
    }
    sets.set(archive.data, archive.digest)
  }
  return sets
})

export const slotDigests = (slot: InstallationSlot): ReadonlySet<string> => new Set([
  ...(slot.cleanup ?? []).map(one => ({ digest: one.digest })), slot.installation, slot.installation?.previous, slot.installation?.later, slot.pending?.target,
  slot.pending?.selection, slot.pending?.selection?.previous, slot.pending?.selection?.later,
].filter(one => one !== undefined).map(one => one.digest))

/** Corrupt ownership records conservatively prevent all manifest collection in the area. */
export const forgetUnusedManifests = (records: Records, area: string, custody?: InstallationCustody) => Effect.gen(function* () {
  custody?.requestCollection(area)
  const token = custody?.collection(area)
  const range = prefixRange(recordKey(area))
  const installations = yield* listRecords(records, "installation", range)
  const archives = yield* listRecords(records, "archive", range)
  const used = new Set<string>(custody?.holds(area).map(hold => hold.digest) ?? [])
  for (const stored of installations) {
    const versions = installationVersions(stored.value)
    if (versions === undefined) { return yield* corruptRecord(records, "installation", stored.key) }
    for (const version of versions) { used.add(version.digest) }
  }
  for (const stored of archives) {
    const archive = parseArchive(stored.value)
    if (archive === undefined) {
      return yield* corruptRecord(records, "archive", stored.key)
    }
    used.add(archive.digest)
  }
  const usedKeys = new Set([...used].map(digest => recordKey(area, digest)))
  for (const stored of yield* listRecords(records, "manifest", range)) {
    const keep = usedKeys.has(stored.key)
    if (!keep) {
      const removed = yield* Effect.tryPromise({
        try: () => records.storage.remove("manifest", stored.key, stored.revision), catch: records.failures.storage,
      })
      if (!removed) {
        return yield* records.failures.storage({ code: "manifest-conflict", key: stored.key })
      }
    }
  }
  custody?.collected(area, token)
})

/** Existing area-open / maintenance work calls this even when no installation is active. */
export const collectManifests = (records: Records, custody: InstallationCustody, area: string) =>
  Effect.suspend(() => custody.collection(area) === undefined ? Effect.void :
    custody.manifests(area, Effect.suspend(() => custody.collection(area) === undefined ? Effect.void :
      forgetUnusedManifests(records, area, custody))))
