import { selectionFactBytes } from "../records/selection-facts.ts"
import { Effect } from "effect"
import type { Admission, Installation, InstallationSlot, Selection, SwitchReceipt } from "../ports/records.ts"

/** A lost acknowledgement may be recovered only from this original attempt's exact receipt. */
export function completeInstall<E>(selection: Selection, fresh: InstallationSlot, result: { readonly receipt: SwitchReceipt; readonly installation: Installation }, admit: Admission<E, never>) {
  const { receipt, installation } = result
  return selection.completeAdmitted(fresh, { receipt, installation }, admit).pipe(Effect.catch((failure) => Effect.gen(function* () {
    const known = yield* selection.outcome(fresh.key, receipt.binding.operation)
    if (known === undefined || !("status" in known) || known.status !== "committed" || known.installationId !== receipt.installationId ||
      known.payload !== receipt.payload || selectionFactBytes(known.request) !== selectionFactBytes(receipt.request) ||
      selectionFactBytes(known.binding) !== selectionFactBytes(receipt.binding)) {return yield* Effect.fail(failure)}
  })), Effect.asVoid)
}
