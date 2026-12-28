import type { OperationBinding } from "./records.ts"

/** Evidence held by the same live supervised entry, never a durable outcome or capability. */
export interface AcceptedSubmission {
  readonly record: (fact: { readonly binding: OperationBinding; readonly installationId: string }) => void
  readonly known: () => boolean
  /** Actual original work has returned; observer timeout and canonical acceptance do not set this. */
  readonly settled: () => boolean
}
