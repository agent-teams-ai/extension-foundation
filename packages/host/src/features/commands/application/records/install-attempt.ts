import type { Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { Failure } from "../ports/failures.ts"
import type { AcceptedSubmission } from "../ports/submission.ts"
import type { RetainedArchive } from "../ports/retention.ts"
import type { InstallationSlot, PendingSwitch, SelectionProposal, Subject } from "../ports/records.ts"
import type { ReviewAccess } from "./review-access.ts"
import type { installFacts } from "./install-facts.ts"
import type { previewPackage } from "../use-cases/preview-package.ts"

/** Immutable input of one original reviewed publisher, not a persistent job or another authority. */
export interface InstallInput<Permission extends Item> {
  readonly by: Subject; readonly choice: "fresh" | "reuse" | "delete"; readonly operation: string; readonly bindingChoice: string
  readonly data: { readonly kind: "fresh" } | { readonly kind: "reuse"; readonly archive: RetainedArchive }
  readonly facts: NonNullable<ReturnType<typeof installFacts>>
  readonly slot: InstallationSlot
  readonly preview: Effect.Success<ReturnType<typeof previewPackage<Permission>>>
  readonly reviewDeadline: number; readonly current: () => boolean
  readonly accepted: AcceptedSubmission; readonly access: ReviewAccess
  readonly hostOpen: Effect.Effect<void, Failure | Error>
  readonly adopt: () => Effect.Effect<unknown, Failure | Error>
}
/** Classification of effects in this live publisher only; canonical S7 records decide every outcome. */
export interface InstallProgress { phase: "preparation" | "publication" | "adoption"; reason: string; targetMayExist: boolean }
export interface AcceptedInstall<Permission extends Item> {
  readonly input: InstallInput<Permission>; readonly reservation: InstallationSlot; readonly progress: InstallProgress
}
export interface PreparedInstall { readonly fresh: InstallationSlot; readonly pending: PendingSwitch; readonly selected: SelectionProposal }
