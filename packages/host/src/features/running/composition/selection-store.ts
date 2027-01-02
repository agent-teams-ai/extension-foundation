import { AdmissionDenied, RevisionChanged } from "../../installations/contracts/errors.ts"
import type { SelectionOperations, SelectionStore } from "../application/ports/selection-store.ts"

/** Translate the declared installation capability's failures without changing its owner or writes. */
export function selectionStore(operations: SelectionOperations): SelectionStore {
  return Object.freeze({ observe: operations.observe, complete: operations.complete, completeAdmitted: operations.completeAdmitted,
    failureKind: (failure: unknown): ReturnType<SelectionStore["failureKind"]> => failure instanceof AdmissionDenied ? "admission-denied"
      : failure instanceof RevisionChanged ? "revision-changed" : undefined })
}
