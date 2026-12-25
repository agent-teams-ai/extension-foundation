import type { Failures } from "../application/ports/failures.ts"
import { InvalidValue, NotFound, RevisionChanged, StorageFailed } from "../contracts/errors.ts"

export const failures: Failures = Object.freeze({
  storage: (cause: unknown) => new StorageFailed({ cause }),
  revision: (target: string) => new RevisionChanged({ target }),
  missing: (target: string) => new NotFound({ target }),
  value: (target: string, problems: readonly string[]) => new InvalidValue({ target, problems }),
})
