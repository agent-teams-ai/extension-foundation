import type { Effect } from "effect"
import type { Installation, OperationBinding, PluginKey, SelectionRequest, SwitchReceipt } from "./instance.ts"
import type { InstallationSlot } from "./live.ts"

export interface AdmissionFacts {
  readonly key: PluginKey; readonly binding: OperationBinding
  readonly installationId: string; readonly request: SelectionRequest
}
export interface SelectionOperations {
  readonly observe: (key: PluginKey) => Effect.Effect<InstallationSlot, unknown>
  /** Technical rejection only. Business publication has its own mandatory admission. */
  readonly complete: (slot: InstallationSlot, result: { readonly receipt: Extract<SwitchReceipt, { readonly status: "rejected" }> }) => Effect.Effect<InstallationSlot, unknown>
  readonly completeAdmitted: <E, R>(slot: InstallationSlot, result: { readonly receipt: SwitchReceipt; readonly installation: Installation },
    admit: (facts: AdmissionFacts) => Effect.Effect<void, E, R>) => Effect.Effect<InstallationSlot, unknown, R>
}
export interface SelectionStore extends SelectionOperations {
  readonly failureKind: (failure: unknown) => "admission-denied" | "revision-changed" | undefined
}
