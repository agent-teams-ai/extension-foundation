import type { Effect } from "effect"
import type { Build, Installation, OperationBinding, PendingSwitch, PluginKey, SelectionRequest, SwitchReceipt } from "./instance.ts"

export interface InstallationSlot {
  readonly domainId: string; readonly generationSequence: number
  readonly key: PluginKey; readonly revision: number; readonly condition: string; readonly basis: string
  readonly installation?: Installation; readonly pending?: PendingSwitch; readonly receipts: readonly SwitchReceipt[]
}
export interface MatchingAdoption {
  readonly installationId: string; readonly generationId: string; readonly headRevision: string
}
export interface SwitchReport {
  readonly operation: string
  readonly publication: "pending" | "not-requested" | "committed" | "rejected" | "refused"
  readonly reason?: string
  readonly adoption: "pending" | "matched" | "degraded" | "superseded" | "not-requested"
  readonly cleanup: "pending" | "complete" | "degraded"
  readonly holds: readonly string[]
}
export interface RuntimeChange {
  readonly admit: (facts: { readonly key: PluginKey; readonly binding: OperationBinding; readonly installationId: string; readonly request: SelectionRequest }) => Effect.Effect<void, unknown>
  readonly current: Installation
  readonly slot: InstallationSlot
  readonly next: Installation
  readonly build: Build
  readonly activate: () => void
  readonly deadline: number
  /** The existing actions/access owner applies its coherent plan, then acknowledges exact identity. */
  readonly adopt: (selection: Installation, guard: { readonly signal: AbortSignal; readonly current: () => boolean }) => Effect.Effect<MatchingAdoption, unknown>
}
