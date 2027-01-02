import type { ArchiveRecord } from "../../domain/archive-record.ts"

export const archiveDeletionCause = (parsed: ArchiveRecord, current: ArchiveRecord | undefined) => ({
  code: "archive-deleting", target: parsed.key.plugin, installationId: current?.installationId ?? parsed.installationId,
  operation: current?.deleting?.operation ?? parsed.deleting?.operation,
})
