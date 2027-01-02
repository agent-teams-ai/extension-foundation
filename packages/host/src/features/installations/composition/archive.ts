import { Effect } from "effect"
import type { InstallationCustody } from "../application/ports/custody.ts"
import type { PluginKey } from "../application/ports/installation.ts"
import type { ArchiveRecord } from "../domain/archive-record.ts"
import type { Records } from "../application/records/access.ts"
import { keepManifest } from "../application/records/keep-manifest.ts"
import { collectManifests } from "../application/records/protected-sets.ts"
import { beginArchiveDelete } from "../application/use-cases/begin-archive-delete.ts"
import { getArchive } from "../application/use-cases/get-archive.ts"
import { listArchives } from "../application/use-cases/list-archives.ts"
import { putArchive } from "../application/use-cases/put-archive.ts"
import { removeArchive } from "../application/use-cases/remove-archive.ts"

export const makeArchive = (records: Records, custody: InstallationCustody) => ({
  beginDelete: (key: PluginKey, request: Parameters<typeof beginArchiveDelete>[2]) => custody.change(key, beginArchiveDelete(records, key, request)),
  collectManifests: (area: string) => Effect.suspend(() => { if (custody.collection(area) === undefined) {custody.requestCollection(area);} return collectManifests(records, custody, area) }),
  get: (key: PluginKey) => getArchive(records, key),
  list: (area: string) => listArchives(records, area),
  saveManifest: (area: string, digest: string, manifest: Parameters<typeof keepManifest>[2]) =>
    custody.manifests(area, keepManifest(records, { area, digest }, manifest)),
  put: (value: ArchiveRecord & { readonly revision: number }, expected: number | undefined) => custody.change(value.key, custody.manifests(value.key.area, putArchive(records, value, expected))),
  remove: (key: PluginKey, installationId: string, revision: number) => custody.change(key, removeArchive(records, key, { installationId, revision }, custody)),
})
