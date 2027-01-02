/** Closed choices offered by the Host's immutable review, never an editable data plan. */
type RollbackData = "keep" | "before-update"
export type VersionChoice = { readonly action: "update"; readonly choice: "update" }
  | { readonly action: "rollback"; readonly choice: RollbackData }
