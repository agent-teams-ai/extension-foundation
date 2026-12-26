import { RevisionChanged, StorageFailed } from "../../installations/contracts/errors.ts"
import { CallFailed } from "../contracts/errors.ts"
import type { Failures } from "../application/ports/instance.ts"

export const failures: Failures = Object.freeze({
  call: (code, retry, detail) => new CallFailed(detail === undefined ? { code, retry } : { code, retry, detail }),
  isCall: (error): error is CallFailed => error instanceof CallFailed,
  isStorage: (error) => error instanceof StorageFailed,
  isRevisionChanged: (error) => error instanceof RevisionChanged,
} satisfies Failures)
