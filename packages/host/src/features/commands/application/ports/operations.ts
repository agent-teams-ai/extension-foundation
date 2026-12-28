import type { Effect } from "effect"
import type { OperationFact } from "../../domain/operation.ts"
import type { Failure } from "./failures.ts"
import type { PluginKey } from "./records.ts"

/** Reads the existing canonical installation slot, including its vacant form. */
export interface Operations {
  readonly execution: (key: PluginKey, operation: string) => { readonly operation: string; readonly adoption: "pending" | "matched" | "degraded" | "superseded" | "not-requested"; readonly cleanup: "pending" | "complete" | "degraded" } | undefined
  readonly outcome: (key: PluginKey, operation: string) => Effect.Effect<OperationFact | undefined, Failure>
}
