import { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { Failure } from "../ports/failures.ts"
import type { Admission, SwitchReceipt } from "../ports/records.ts"
import type { AreaState } from "../records/area-state.ts"
import type { AcceptedInstall } from "../records/install-attempt.ts"
import { admissionRefusal } from "../records/admission-refusal.ts"
import { oweInstallData, oweInstallRecovery } from "../records/install-debt.ts"
import { completeInstall } from "./complete-install.ts"
import { rejectInstall } from "./reject-install.ts"
import { prepareInstall } from "./prepare-install.ts"
import { finishReuse } from "./finish-reuse.ts"
import type { Submitting } from "./submit-install.ts"

/** One original accepted publisher; only settled preparation failures may technically reject its attempt. */
export function publishInstall<P, R, E, Permission extends Item>(deps: Submitting<P, R, E, Permission>, state: AreaState,
  attempt: AcceptedInstall<Permission>, admit: Admission<Failure | Error, never>) {
  return Effect.gen(function* () {
    const { input, reservation, progress } = attempt
    const prepared = yield* prepareInstall(deps, state, attempt).pipe(Effect.map(value => ({ ok: true as const, ...value })),
      Effect.catch(failure => rejectInstall(deps.technicalSelection, reservation, progress.reason, failure).pipe(
        Effect.ensuring(Effect.sync(() => { oweInstallData(state, attempt) })), Effect.as({ ok: false as const }))))
    if (!prepared.ok) {return}
    const { fresh, pending, selected } = prepared
    const receipt: SwitchReceipt = { binding: pending.binding, installationId: pending.installationId, request: pending.request,
      payload: pending.payload, status: "committed", head: { generationId: selected.generationId, revision: selected.headRevision } }
    progress.phase = "publication"
    const completed = yield* completeInstall(deps.selection, fresh, { receipt,
      installation: { ...selected, revision: fresh.revision, generationSequence: fresh.generationSequence } }, admit).pipe(Effect.as(true), Effect.catch(failure => {
        const reason = admissionRefusal(failure)
        return reason === undefined ? Effect.fail(failure) : rejectInstall(deps.technicalSelection, reservation, reason, failure).pipe(
          Effect.ensuring(Effect.sync(() => { oweInstallData(state, attempt) })), Effect.as(false))
      }))
    if (!completed) {return}
    progress.phase = "adoption"
    yield* input.adopt()
    if (input.data.kind === "reuse") {
      const archived = input.data.archive
      yield* finishReuse(deps, archived).pipe(Effect.catch(() => Effect.sync(() => {
        state.cleanupDebts = [...state.cleanupDebts, { plugin: input.slot.key.plugin, installationId: archived.installationId,
          operation: input.operation, phase: "archive", code: "storage-failed" }]
      })))
    }
  }).pipe(Effect.catch(failure => Effect.sync(() => { oweInstallRecovery(state, attempt) }).pipe(Effect.andThen(Effect.fail(failure)))))
}
