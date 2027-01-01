import type { Effect } from "effect"
import type { OperationBinding, PluginKey, SelectionRequest } from "./installation.ts"

/** A detached snapshot of the exact transition validated by the canonical owner. */
export interface AdmissionFacts {
  readonly key: PluginKey; readonly binding: OperationBinding
  readonly installationId: string; readonly request: SelectionRequest
}
/** Readonly rights checks only; never reenter custody or perform a mutation. */
export type Admission<E, R> = (facts: AdmissionFacts) => Effect.Effect<void, E, R>
