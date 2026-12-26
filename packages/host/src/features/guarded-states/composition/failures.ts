import { InvalidValue } from "../../installations/contracts/errors.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Failures } from "../application/ports/neighbours.ts"

export const failures: Failures = Object.freeze({
  value: (target, problems) => new InvalidValue({ target, problems }),
  call: (code, retry) => new CallFailed({ code, retry }),
} satisfies Failures)
