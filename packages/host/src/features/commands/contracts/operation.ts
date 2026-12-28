export type ChangeAction = "install" | "update" | "rollback" | "remove"
/** Receipt, executable adoption and physical cleanup knowledge remain distinct. */
export type AdoptionStatus = "not-established" | "pending" | "matched" | "degraded" | "superseded" | "not-requested"
export type CleanupStatus = "not-established" | "pending" | "complete" | "degraded"
export type OperationStatus = { readonly operation: string } & (
  | { readonly status: "pending"; readonly action: ChangeAction; readonly stage: "accepted" }
  | { readonly status: "refused"; readonly action: ChangeAction; readonly code: string }
  | { readonly status: "removed"; readonly action: "remove"; readonly cleanup: "not-established" }
  | { readonly status: "selected"; readonly action: ChangeAction; readonly adoption: AdoptionStatus; readonly cleanup: CleanupStatus }
  | { readonly status: "unavailable"; readonly reason: "not-established" | "not-retained" | "authority-unavailable" }
)
