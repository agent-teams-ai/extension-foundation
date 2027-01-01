import type { Manifest } from "@extension-foundation/core"
import { Data } from "effect"
import type { Effect, Scope } from "effect"
import type { RevisionChanged, StorageFailed } from "../../installations/contracts/errors.ts"
import type { Installation, PluginKey } from "../../installations/contracts/installations.ts"
import type { AdmissionFacts, InstallationSlot } from "../../installations/contracts/selection.ts"
import type { StartFailed } from "../../plugin-instance/contracts/errors.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"

export class PluginBusy extends Data.TaggedError("PluginBusy")<{ readonly plugin: string }> {}
export class SwitchUnavailable extends Data.TaggedError("SwitchUnavailable")<{ readonly reason: "not-running" | "capacity" }> {}
export class SwitchPending extends Data.TaggedError("SwitchPending")<{ readonly operation: string }> {}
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
export interface Switching {
  /** Wait for actual generation-affine admitted work, nested roots and outstanding writes, not only its facade. */
  readonly hold: (key: PluginKey, wait: number) => Effect.Effect<void, PluginBusy, Scope.Scope>
  /** LMU owns the sole switch. Match installation/generation adoption before updating the existing area entry. */
  readonly update: (change: {
    readonly admit: (facts: AdmissionFacts) => Effect.Effect<void, unknown>
    readonly current: Installation; readonly next: Installation; readonly manifest: Manifest; readonly ports: PluginPorts
    readonly reservation: InstallationSlot; readonly deadline: number
    readonly adopt: (selection: Installation, guard: { readonly signal: AbortSignal; readonly current: () => boolean }) => Effect.Effect<MatchingAdoption, unknown>
  }) => Effect.Effect<SwitchReport, StartFailed | RevisionChanged | StorageFailed | SwitchUnavailable | SwitchPending>
  /** Passive status of the owned original handle; no retry creates another switch. */
  readonly switchStatus: (key: PluginKey, operation: string) => SwitchReport | undefined
  readonly reconcile: (key: PluginKey, operation: string) => Effect.Effect<SwitchReport | undefined>
}
