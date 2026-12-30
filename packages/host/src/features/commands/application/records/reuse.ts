import type { Json } from "@extension-foundation/core"
import type { RetainedArchive } from "../ports/retention.ts"
import { reviewBytes } from "./version-decision.ts"

export const reuseChoice = (archive: Pick<RetainedArchive, "installationId" | "revision" | "digest" | "data">): string => reviewBytes({ mode: "reuse",
  installationId: archive.installationId, revision: archive.revision, digest: archive.digest, data: archive.data })

export function reviewedReuse(value: Json) {
  if (typeof value !== "object" || value === null || !("archive" in value) || typeof value.archive !== "string") {return}
  try {
    const archive: unknown = JSON.parse(value.archive)
    if (typeof archive !== "object" || archive === null || !("installationId" in archive) || typeof archive.installationId !== "string" ||
      !("revision" in archive) || typeof archive.revision !== "number" || !Number.isSafeInteger(archive.revision) || archive.revision < 1 ||
      !("digest" in archive) || typeof archive.digest !== "string" || !("data" in archive) || typeof archive.data !== "string") {return}
    return { bytes: value.archive, installationId: archive.installationId, revision: archive.revision, digest: archive.digest, data: archive.data }
  } catch { return }
}

export function installationChoice(value: Json, choice: "fresh" | "reuse" | "delete"): string | undefined {
  const archive = reviewedReuse(value)
  if (typeof value === "object" && value !== null && "archive" in value && archive === undefined) {return}
  return archive === undefined ? choice === "fresh" ? "fresh" : undefined : choice === "reuse" ? reuseChoice(archive) : undefined
}
