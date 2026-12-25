import { CallFailed } from "../contracts/errors.ts"
import type { Failures } from "../application/ports/instance.ts"

export const failures: Failures = Object.freeze({
  call: (code, retry, detail) => new CallFailed(detail === undefined ? { code, retry } : { code, retry, detail }),
  isCall: (error): error is CallFailed => error instanceof CallFailed,
} satisfies Failures)
