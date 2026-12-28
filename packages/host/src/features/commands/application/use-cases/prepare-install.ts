import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AreaState } from "../records/area-state.ts"
import type { AcceptedInstall, PreparedInstall } from "../records/install-attempt.ts"
import { refuse, requireManage } from "../records/guard.ts"
import { openSource } from "../records/open-source.ts"
import { reviewBytes, versionDecision } from "../records/version-decision.ts"
import { previewPackage } from "./preview-package.ts"
import { reusePreview } from "./reuse-preview.ts"
import { stageReuse } from "./stage-reuse.ts"
import type { Submitting } from "./submit-install.ts"

/** A process-local preparation result is produced only after actual staging and authoritative fresh reads. */
export function prepareInstall<P, R, E, Permission extends Item>(deps: Submitting<P, R, E, Permission>, state: AreaState, attempt: AcceptedInstall<Permission>) {
  return Effect.gen(function* () {
    const { input, reservation, progress } = attempt, { facts, preview } = input, key = input.slot.key
    if (reservation.basis !== input.slot.basis) {return yield* refuse(deps, "revision-changed")}
    progress.reason = "not-allowed"
    yield* requireManage(deps, state.area, input.by)
    progress.reason = "cancelled"
    yield* input.hostOpen
    progress.reason = "manifest-write-failed"
    yield* deps.archive.saveManifest(state.area, facts.digest, preview.manifest)
    progress.reason = "artifact-read-failed"
    const opened = yield* openSource(deps.sources.packages, facts.source)
    progress.reason = "revision-changed"
    if (opened.digest !== facts.digest) {return yield* refuse(deps, "revision-changed")}
    progress.reason = "artifact-write-failed"
    yield* Effect.tryPromise({ try: () => deps.files.put(facts.digest, opened.files), catch: deps.failures.storage })
    progress.reason = "cancelled"
    yield* input.hostOpen
    progress.reason = "staging-failed"
    progress.targetMayExist = true
    if (input.data.kind === "fresh") {yield* deps.stateSets.stage({ key, set: facts.data, digest: facts.digest, manifest: preview.manifest }, () => Effect.void)}
    else {yield* stageReuse(deps, state, attempt)}
    progress.reason = "revision-changed"
    const fresh = yield* deps.selection.observe(key), pending = fresh.pending
    if (pending?.binding.operation !== input.operation || pending.stageClaimed !== true || pending.selection === undefined || fresh.basis !== reservation.basis) {return yield* refuse(deps, "revision-changed")}
    const reviewed = yield* previewPackage<Permission>(deps.sources, { state, names: deps.neighbours.names, summary: deps.neighbours.summary }, facts.source)
    const reused = input.data.kind === "fresh" ? undefined : yield* reusePreview(deps, state.area, input.data.archive, reviewed)
    if (versionDecision({ ...reviewed, ...(reused === undefined ? {} : { reuse: reused }) }) !== facts.display || reviewBytes(state.choices) !== facts.choices) {return yield* refuse(deps, "revision-changed")}
    progress.reason = "not-allowed"
    yield* requireManage(deps, state.area, input.by)
    progress.reason = "cancelled"
    yield* input.hostOpen
    return { fresh, pending, selected: pending.selection } satisfies PreparedInstall
  })
}
