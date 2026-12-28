import { canonicalJson } from "@extension-foundation/core"
import type { RetainedArchive, RetentionDebt, RetentionPorts } from "../ports/retention.ts"

const archiveFacts = (value: RetainedArchive) => ({ key: { ...value.key }, installationId: value.installationId,
  version: value.version, digest: value.digest, source: value.source, data: value.data, generation: value.generation,
  removedAt: value.removedAt, ...(value.expiresAt === undefined ? {} : { expiresAt: value.expiresAt }) })
export const sameArchive = (left: RetainedArchive, right: RetainedArchive): boolean =>
  canonicalJson(archiveFacts(left)) === canonicalJson(archiveFacts(right))

const debtCode = (error: unknown): RetentionDebt["code"] => {
  if (error === undefined) {return "pending"}
  if (typeof error === "object" && error !== null && "_tag" in error) {
    const { _tag: tag } = error
    if (tag === "RevisionChanged") {return "revision-changed"}
  }
  return "storage-failed"
}
export const debt = (archive: RetainedArchive, phase: RetentionDebt["phase"], error?: unknown): RetentionDebt => ({
  plugin: archive.key.plugin, installationId: archive.installationId, phase, code: debtCode(error),
})
export const stale = (ports: Pick<RetentionPorts, "failures">, archive: RetainedArchive) => ports.failures.revision(archive.key.plugin)

export const removalChoice = (archive: Pick<RetainedArchive, "removedAt" | "expiresAt">, mode: "keep" | "delete"): string => canonicalJson({
  mode, removedAt: archive.removedAt, ...(archive.expiresAt === undefined ? {} : { expiresAt: archive.expiresAt }),
})
