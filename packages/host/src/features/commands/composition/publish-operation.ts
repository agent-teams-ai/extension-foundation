import type { OperationStatus } from "../contracts/operation.ts"
import type { OperationObservation } from "../application/records/operation-observation.ts"

/** Maps receipt evidence to the public vocabulary without manufacturing executable adoption or data cleanup. */
export function publishOperation(value: OperationObservation): OperationStatus {
  const { operation, receipt, execution } = value
  switch (receipt.kind) {
    case "absent": return { operation, status: "unavailable", reason: "not-established" }
    case "expired": return { operation, status: "unavailable", reason: "not-retained" }
    case "authority-unavailable": return { operation, status: "unavailable", reason: "authority-unavailable" }
    case "accepted": return { operation, status: "pending", action: receipt.action, stage: "accepted" }
    case "refused": return { operation, status: "refused", action: receipt.action, code: receipt.reason }
    case "committed": return receipt.action === "remove" ? { operation, status: "removed", action: "remove", cleanup: "not-established" }
      : { operation, status: "selected", action: receipt.action, adoption: execution?.adoption ?? "not-established",
        cleanup: execution === undefined || execution.cleanup === "complete" ? "not-established" : execution.cleanup }
  }
}
