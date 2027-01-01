import type { Failures } from "../application/ports/failures.ts"
import { AdmissionDenied, InvalidValue, NotFound, RevisionChanged, StateCorrupt, StorageFailed } from "../contracts/errors.ts"

export const failures: Failures = Object.freeze({
  stateCorrupt: (target: string) => new StateCorrupt({ target }),
  admission: (target: string) => new AdmissionDenied({ reason: "timeout", target }),
  storage: (cause: unknown) => new StorageFailed({ cause }),
  revision: (target: string) => new RevisionChanged({ target }),
  missing: (target: string) => new NotFound({ target }),
  value: (target: string, problems: readonly string[]) => new InvalidValue({ target, problems }),
})
