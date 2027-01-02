import type { PendingSwitch, SwitchReceipt } from "../ports/records.ts"

/** Original reviewed operation fields; this comparison never creates an accepted witness. */
export const sameReviewedOperation = (known: PendingSwitch | SwitchReceipt, expected: {
  readonly action: string; readonly choice: string; readonly installationId: string
  readonly basis: string; readonly generationId: string; readonly digest?: string
}) => known.binding.action === expected.action && known.binding.choice === expected.choice &&
  known.installationId === expected.installationId && known.request.basis === expected.basis &&
  known.request.candidate.generationId === expected.generationId &&
  (expected.digest === undefined || known.request.candidate.closureId === expected.digest)
