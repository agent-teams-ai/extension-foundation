import type { StorageFailed } from "../../installations/contracts/errors.ts"
import type { MigrationFailed as NativeMigrationFailed } from "../application/records/migration-failed.ts"
import type { MigrationFailed } from "../contracts/version-changes.ts"

/** Preserve the original category and safe identity while withholding the native error carrier. */
export const publicMigrationFailure = (failure: NativeMigrationFailed | StorageFailed): MigrationFailed | StorageFailed => {
  const { _tag: tag } = failure
  return tag === "StorageFailed" ? failure : Object.freeze({
    _tag: "MigrationFailed" as const,
    state: failure.state,
    ...(failure.step === undefined ? {} : { step: failure.step }),
    reason: failure.reason,
  })
}
