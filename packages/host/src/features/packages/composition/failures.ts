import type { Problem } from "@extension-foundation/core"
import type { Failures } from "../application/ports/failures.ts"
import { PackageRefused } from "../contracts/errors.ts"
import type { PackageRefusalCode } from "../contracts/errors.ts"

export const failures: Failures = Object.freeze({
  refuse: (code: PackageRefusalCode, problems?: readonly Problem[]) =>
    new PackageRefused({ code, ...(problems === undefined ? {} : { problems }) }),
  known: (cause: unknown) => (cause instanceof PackageRefused ? cause : undefined),
})
