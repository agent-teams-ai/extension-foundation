import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { RetainedArchive } from "../ports/retention.ts"
import type { Reviewing } from "./review-install.ts"
import type { previewPackage } from "./preview-package.ts"

/** An explicit new installation copies ordinary data; it inherits no namespace, token or grant authority. */
export function reusePreview<Entry extends Item>(deps: Reviewing<Entry>, area: string, archive: RetainedArchive,
  preview: Effect.Success<ReturnType<typeof previewPackage<Entry>>>) {
  return Effect.gen(function* () {
    const from = { manifest: yield* deps.sources.installations.manifest(area, archive.digest), digest: archive.digest, set: archive.data }
    const plan = deps.versionPreparation.plan({ from, to: { manifest: preview.manifest, digest: preview.digest, set: "review-target" } })
    return { version: archive.version, removedAt: archive.removedAt, ...(archive.expiresAt === undefined ? {} : { expiresAt: archive.expiresAt }),
      data: { ...plan, set: "copy" as const }, transfers: ["ordinary-data", "settings"] as const, clears: ["old-namespace", "tokens", "grants"] as const }
  })
}
