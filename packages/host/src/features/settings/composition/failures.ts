import { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { Failures } from "../application/ports/neighbours.ts"

export const failures: Failures = Object.freeze({
  storage: (cause: unknown) => new StorageFailed({ cause }),
  value: (target: string, problems: readonly string[]) => new InvalidValue({ target, problems }),
})
