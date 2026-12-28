import { Effect } from "effect"
import { copiedRecord, sameCopy } from "../records/reuse-plan.ts"
import { listPlugin, loadRecord, removeRecord } from "../records/records.ts"
import type { Sources } from "../records/records.ts"
import type { PluginKey, StorageFailure } from "../ports/neighbours.ts"

/** Borrowed canonical lease, not another acquisition or acknowledgement. */
export interface RejectedReuseLease {
  readonly key: PluginKey
  readonly operation: string
  readonly installation: string
  readonly digest: string
  readonly current: Effect.Effect<void, StorageFailure>
}

export const discardRejectedReuse = (sources: Sources, lease: RejectedReuseLease) => Effect.gen(function* () {
  yield* lease.current
  const current = yield* sources.installations.get(lease.key)
  // Updates/rollbacks use the active installation namespace, which this cleanup must never clear.
  if (current?.installationId === lease.installation) {return}
  const rows = yield* listPlugin(sources, { ...lease.key, installationId: lease.installation })
  for (const row of rows) {
    const provenance = row.record.reuse
    if (provenance !== undefined && provenance.operation !== lease.operation) {continue}
    const fail = () => Effect.fail(sources.failures.storage(new Error("settings reuse cleanup ownership unresolved")))
    if (provenance === undefined || provenance.source === lease.installation) {return yield* fail()}
    const parts = row.key.split("/")
    const owner = decodeURIComponent(parts.at(-2)!)
    const source = yield* loadRecord(sources, { ...lease.key, installationId: provenance.source }, owner)
    if (source.revision === "absent") {return yield* fail()}
    const manifest = yield* sources.installations.manifest(lease.key.area, lease.digest).pipe(Effect.mapError(sources.failures.storage))
    const expected = copiedRecord({ key: row.key, revision: source.revision, record: source.record },
      { operation: lease.operation, target: lease.installation, source: { id: provenance.source, revision: provenance.archiveRevision } }, manifest.settings)
    if (expected === undefined || !sameCopy(row.record, expected)) {return yield* fail()}
    yield* lease.current
    if (!(yield* removeRecord(sources, row))) {return yield* fail()}
  }
}).pipe(Effect.uninterruptible)
