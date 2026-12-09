/** Private TEST carrier types, checked against the packaged draft JSON Schema. */
export type CandidateOperation = "add" | "observe" | "decorate" | "replace";
export interface CandidateEnvelope<Payload = unknown> {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly extensionPoint: { readonly id: string; readonly revision: number };
  readonly contract: { readonly id: string; readonly revision: number };
  readonly operation: CandidateOperation;
  readonly required: boolean;
  readonly payload: Payload;
}
