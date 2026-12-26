import type { Problem } from "@extension-foundation/core"
import type { Cause } from "effect"
import type { RefusalCode } from "../../domain/codes.ts"

export type PackageFailure = Cause.YieldableError & {
  readonly _tag: "PackageRefused"
  readonly code: RefusalCode
  readonly problems?: readonly Problem[]
}

/** Makes the error of the published contract, which this layer does not import. */
export interface Failures {
  readonly refuse: (code: RefusalCode, problems?: readonly Problem[]) => PackageFailure
  /** The refusal that a source threw, if that is what it threw. */
  readonly known: (cause: unknown) => PackageFailure | undefined
}
