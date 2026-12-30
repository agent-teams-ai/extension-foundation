import { Effect } from "effect"
import type { Admission, InstallationSlot, PendingDraft, Selection } from "../ports/records.ts"
import { matchesReservation } from "../records/reservation.ts"

/** A lost reservation reply rejoins only the exact owner-accepted payload; it never creates a second attempt. */
export function reserveReviewed<E>(selection: Selection, slot: InstallationSlot, draft: PendingDraft, admit: Admission<E, never>) {
  return selection.reserveAdmitted(slot, draft, admit).pipe(Effect.catch((failure) => Effect.gen(function* () {
    if (typeof failure !== "object" || failure === null || !("_tag" in failure)) {return yield* Effect.fail(failure)}
    const { _tag: tag } = failure
    if (tag !== "StorageFailed") {return yield* Effect.fail(failure)}
    const fresh = yield* selection.observe(slot.key)
    if (!matchesReservation({ key: slot.key, domainId: slot.domainId, draft }, fresh)) {return yield* Effect.fail(failure)}
    return fresh
  })))
}
