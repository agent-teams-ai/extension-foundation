import { Effect } from "effect"
import { sameArchive, stale } from "../records/retention.ts"
import type { DeletionIntent, RetainedArchive, ArchiveCleanupPorts } from "../ports/retention.ts"

/** Runs under the existing area change permit. The archive remains the durable cleanup obligation until last. */
export const deleteArchived = (ports: ArchiveCleanupPorts, approved: RetainedArchive, approval: DeletionIntent) => Effect.gen(function* () {
  const snapshot = yield* Effect.try({ try: () => structuredClone({ archive: approved, intent: approval }), catch: ports.failures.storage })
  const expected = snapshot.archive
  const intent = snapshot.intent
  yield* ports.authorize()
  const current = yield* ports.archive.get(expected.key)
  if (current === undefined || (current.revision !== expected.revision && current.deleting?.operation !== intent.operation) || !sameArchive(current, expected)) {
    return yield* Effect.fail(stale(ports, expected))
  }
  const owner = yield* ports.selections.observe(expected.key)
  if (owner.installation !== undefined || owner.pending !== undefined) {return yield* Effect.fail(stale(ports, expected))}
  const marked = yield* ports.archive.beginDelete(current.key, { installationId: current.installationId, revision: current.revision, intent })
  if (!sameArchive(marked, expected) || marked.deleting?.operation !== intent.operation || marked.deleting.at !== intent.at ||
    marked.deleting.reason !== intent.reason) {return yield* Effect.fail(stale(ports, expected))}
  const resourceApproval = { installationId: marked.installationId, archiveRevision: marked.revision }
  yield* ports.authorize()
  yield* ports.data.removeAll(current.key, resourceApproval)
  yield* ports.authorize()
  yield* ports.settings.retire(current.key, { installationId: current.installationId, what: "all" })
  // Reuse or a replacement cannot be inferred from an old snapshot, even after ordinary resources were purged.
  const latest = yield* ports.selections.observe(current.key)
  const archive = yield* ports.archive.get(current.key)
  if (latest.installation !== undefined || latest.pending !== undefined || archive === undefined ||
    archive.revision !== marked.revision || !sameArchive(archive, marked)) {return yield* Effect.fail(stale(ports, current))}
  yield* ports.authorize()
  yield* ports.archive.remove(marked.key, marked.installationId, marked.revision)
})
