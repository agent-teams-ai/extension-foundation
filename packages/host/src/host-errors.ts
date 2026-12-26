import type { Json } from "@extension-foundation/core"
import { HostError } from "./features/commands/contracts/host-error.ts"
import { InvalidValue, NotFound, RevisionChanged, StorageFailed } from "./features/installations/index.ts"
import { PackageRefused } from "./features/packages/index.ts"
import { CallFailed } from "./features/plugin-instance/index.ts"

// A refusal of checks names what each contribution said.
const said = (detail: Json | undefined): readonly string[] =>
  typeof detail === "object" && detail !== null && "refusals" in detail && Array.isArray(detail.refusals)
    ? detail.refusals.flatMap((refusal: unknown) =>
      typeof refusal === "object" && refusal !== null && "text" in refusal && typeof refusal.text === "string"
        ? [refusal.text]
        : [])
    : []

/** What the application sees of a failure. A defect stays what it is. */
export function hostError(failure: unknown): unknown {
  if (failure instanceof CallFailed) {
    const message = [failure.code, ...said(failure.detail)].join(": ")
    return new HostError(failure.code, failure.detail, message, failure.retry)
  }
  if (failure instanceof RevisionChanged) {
    return new HostError("revision-changed")
  }
  if (failure instanceof NotFound) {
    return new HostError("not-found")
  }
  if (failure instanceof StorageFailed) {
    return new HostError("storage-failed")
  }
  if (failure instanceof InvalidValue) {
    return new HostError("invalid-value", { problems: [...failure.problems] })
  }
  if (failure instanceof PackageRefused) {
    const problems = failure.problems?.map(({ code, at, message, fix }) => ({ code, at, message, fix }))
    return new HostError(failure.code, problems === undefined ? undefined : { problems })
  }
  return failure
}
