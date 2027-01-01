export type ChangeAction = "install" | "update" | "rollback" | "remove"
export interface Requester { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface OperationBinding {
  readonly operation: string; readonly by: Requester; readonly action: ChangeAction
  readonly acceptedAt: number; readonly expiresAt: number
}
export type OperationFact = { readonly binding: OperationBinding } & (
  | { readonly status?: never }
  | { readonly status: "committed" }
  | { readonly status: "rejected"; readonly reason: string }
)
/** Canonical receipt knowledge only. Runtime execution and transport status are separate observations. */
export type ReceiptDecision = { readonly kind: "absent" | "expired" }
  | { readonly kind: "accepted" | "committed"; readonly action: ChangeAction }
  | { readonly kind: "refused"; readonly action: ChangeAction; readonly reason: string }
export const sameRequester = (left: Requester, right: Requester): boolean =>
  left.kind === right.kind && left.id === right.id && left.for === right.for

const safeReasons = new Set(["revision-changed", "not-allowed", "requirements-missing", "data-problems",
  "need-problems", "stale-review", "authorization-unavailable", "recovery-required", "manifest-write-failed", "artifact-read-failed", "artifact-write-failed", "staging-failed", "settings-reuse-failed", "migration-failed", "start-failed", "busy", "plugin-busy", "runtime-unavailable", "cancelled", "capacity"])

/** No current head or generation equality can manufacture a historical outcome. */
export function receiptDecision(fact: OperationFact | undefined, now: number): ReceiptDecision {
  if (fact === undefined) {return { kind: "absent" }}
  const { action, expiresAt } = fact.binding
  if (fact.status === undefined) {return { kind: "accepted", action }}
  if (now >= expiresAt) {return { kind: "expired" }}
  if (fact.status === "rejected") {return { kind: "refused", action, reason: safeReasons.has(fact.reason) ? fact.reason : "change-refused" }}
  return { kind: "committed", action }
}
