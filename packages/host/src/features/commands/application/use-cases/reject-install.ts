import { selectionFactBytes } from "../records/selection-facts.ts"
import { Effect } from "effect"
import type { InstallationSlot, TechnicalSelection, SwitchReceipt } from "../ports/records.ts"

/** Only a settled preparation failure may reject this exact reserved attempt. */
export function rejectInstall<E>(selection: TechnicalSelection, reserved: InstallationSlot, reason: string, failure: E) {
  return Effect.gen(function* () {
    const fresh = yield* selection.observe(reserved.key)
    const pending = fresh.pending, accepted = reserved.pending
    if (pending === undefined || accepted === undefined || fresh.domainId !== reserved.domainId ||
      pending.owner !== accepted.owner || pending.payload !== accepted.payload ||
      pending.installationId !== accepted.installationId ||
      selectionFactBytes(pending.request) !== selectionFactBytes(accepted.request) ||
      selectionFactBytes(pending.binding) !== selectionFactBytes(accepted.binding)) {return yield* Effect.fail(failure)}
    const receipt: Extract<SwitchReceipt, { readonly status: "rejected" }> = { status: "rejected", binding: pending.binding, installationId: pending.installationId,
      request: pending.request, payload: pending.payload, reason,
      ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }) }
    yield* selection.reject(fresh, receipt)
  })
}
