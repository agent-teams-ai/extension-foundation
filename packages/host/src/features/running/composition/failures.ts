import { CallFailed, StartFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Failures } from "../application/ports/instance.ts"

export const failures: Failures = Object.freeze({
  start: (reason, cause) => new StartFailed(cause === undefined ? { reason } : { reason, cause }),
  isStart: (error): error is StartFailed => error instanceof StartFailed,
  call: (code, retry) => new CallFailed({ code, retry }),
  isCall: (error): error is CallFailed => error instanceof CallFailed,
} satisfies Failures)
