import type { ReceiptDecision } from "../../domain/operation.ts"
import type { Operations } from "../ports/operations.ts"

/** Evidence observed under the current actor's authorization, before the public transport projection. */
export interface OperationObservation {
  readonly operation: string
  readonly receipt: ReceiptDecision | { readonly kind: "authority-unavailable" }
  readonly execution?: NonNullable<ReturnType<Operations["execution"]>>
}
