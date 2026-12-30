import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { AcceptedInstall } from "../records/install-attempt.ts"
import { manages, refuse } from "../records/guard.ts"
import type { Submitting } from "./submit-install.ts"

/** The data share has settled before settings acquires change custody; the source remains untouched. */
export function stageReuse<P, R, E, Permission extends Item>(deps: Submitting<P, R, E, Permission>, state: AreaState, attempt: AcceptedInstall<Permission>) {
  return Effect.gen(function* () {
    const { input, progress } = attempt, { facts, preview } = input, key = input.slot.key
    if (input.data.kind !== "reuse") {return yield* refuse(deps, "review-mismatch")}
    const archived = input.data.archive
    const from = { manifest: yield* deps.sources.installations.manifest(state.area, archived.digest), digest: archived.digest, set: archived.data }
    const staged = yield* deps.versionPreparation.prepare({ kind: "migrate", key, from,
      to: { manifest: preview.manifest, digest: facts.digest, set: facts.data }, keep: [archived.data] }).pipe(Effect.mapError(deps.failures.storage))
    if (staged.status !== "staged" || staged.set !== facts.data || staged.digest !== facts.digest) {return yield* refuse(deps, "revision-changed")}
    progress.reason = "settings-reuse-failed"
    yield* deps.permissions.settings.reuse(key, { archiveInstallationId: archived.installationId, archiveRevision: archived.revision,
      installationId: facts.installationId, operation: input.operation }, witness => Effect.runPromise(Effect.gen(function* () {
        if (witness.operation !== input.operation || witness.choice !== input.bindingChoice || witness.installationId !== facts.installationId ||
          witness.archive.installationId !== archived.installationId || witness.archive.revision !== archived.revision || witness.archive.digest !== archived.digest ||
          witness.archive.data !== archived.data) { progress.reason = "revision-changed"; return false }
        yield* input.hostOpen
        const allowed = yield* manages(deps, state.area, input.by)
        yield* input.hostOpen
        if (!allowed) { progress.reason = "not-allowed"; return false }
        if (!input.current()) { progress.reason = "revision-changed"; return false }
        return true
      })).catch(() => { progress.reason = "cancelled"; return false }))
  })
}
