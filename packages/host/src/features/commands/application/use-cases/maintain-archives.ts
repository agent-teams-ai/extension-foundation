import { Clock, Effect, Result } from "effect"
import { debt } from "../records/retention.ts"
import type { RetentionDebt, ArchiveMaintenancePorts } from "../ports/retention.ts"
import { deleteArchived } from "./delete-archived.ts"

/** Called on area open and existing daily maintenance, including empty areas. Each deletion uses the existing permit; collection does not hold it. */
export const maintainArchives = (ports: ArchiveMaintenancePorts, area: string) => Effect.gen(function* () {
  const debts: RetentionDebt[] = []
  const now = yield* Clock.currentTimeMillis
  const listed = yield* Effect.result(ports.archive.list(area))
  const archives = Result.isSuccess(listed) ? listed.success : []
  if (Result.isFailure(listed)) {debts.push({ phase: "archive", code: "storage-failed" })}
  for (const archive of archives) {
    const reused = yield* Effect.result(ports.change(ports.finishReuse(archive)))
    if (Result.isFailure(reused)) { debts.push(debt(archive, "archive", reused.failure)); continue }
    if (reused.success) {continue}
    if (archive.deleting === undefined && (archive.expiresAt === undefined || archive.expiresAt > now)) {continue}
    const result = yield* Effect.result(ports.change(deleteArchived(ports, archive, archive.deleting ?? { operation: ports.newOperation(), at: now, reason: "expired" })))
    if (Result.isFailure(result)) {debts.push(debt(archive, "archive", result.failure))}
  }
  const collected = yield* Effect.result(ports.archive.collectManifests(area))
  if (Result.isFailure(collected)) {debts.push({ phase: "manifest-collection", code: "storage-failed" })}
  return { debts }
})
