import { Effect } from "effect"
import type { RecoveryClaims } from "../ports/recovery.ts"
import type { Admission, InstallationSlot, PendingDraft, Selection } from "../ports/records.ts"
import type { AcceptedSubmission } from "../ports/submission.ts"
import type { Failure, Failures } from "../ports/failures.ts"
import { reserveReviewed } from "./reserve-selection.ts"

/** Retain an uncertain original intent through its existing work entry; this does not attest acceptance. */
export function reserveOriginal<E>(selection: Selection, claims: RecoveryClaims,
  attempt: { readonly slot: InstallationSlot; readonly draft: PendingDraft; readonly submission: AcceptedSubmission; readonly unavailable: ReturnType<Failures["refused"]> }, admit: Admission<E, never>) {
  return Effect.suspend((): Effect.Effect<InstallationSlot, E | Failure | ReturnType<Failures["refused"]>> => {
    const { slot, draft } = attempt
    const expected = structuredClone({ key: slot.key, domainId: slot.domainId, draft })
    const id = JSON.stringify([slot.key.plugin, draft.binding.operation])
    if (claims.size >= 10_000 && !claims.has(id)) {return Effect.fail(attempt.unavailable)}
    const witness = { origin: "reservation" as const, expected, settled: attempt.submission.settled }
    claims.set(id, witness)
    const forget = () => { if (claims.get(id) === witness) {claims.delete(id)} }
    return reserveReviewed(selection, slot, draft, admit).pipe(Effect.tap(() => Effect.sync(forget)), Effect.catch(failure => {
      let uncertain = false
      if (typeof failure === "object" && failure !== null && "_tag" in failure) {
        const { _tag: tag } = failure
        uncertain = tag === "StorageFailed"
      }
      if (!uncertain) {forget()}
      return Effect.fail(failure)
    }))
  })
}
