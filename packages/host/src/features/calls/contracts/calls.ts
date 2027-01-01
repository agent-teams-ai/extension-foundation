import type { RootLease } from "../../root-lifetime/contracts/lifetime.ts"
import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { AccessRequest } from "../../access/contracts/access.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"

export interface CapturedCall {
  readonly call: Effect.Effect<Json, CallFailed>
}
export interface Calls {
  /** Host-private actual nested capability; no root-string reconstruction. */
  readonly callNested: (request: AccessRequest, lifetime: RootLease, authority?: () => boolean) => Effect.Effect<Json, CallFailed>
  readonly call: (request: AccessRequest, expected?: { readonly input: string; readonly output: string }) => Effect.Effect<Json, CallFailed>
  /** Required view admission: captures source and target before releasing the area permit. */
  readonly capture: (request: AccessRequest, source: { readonly current: () => boolean; readonly observeSettlement?: (settled: Promise<void>) => void }) => Effect.Effect<CapturedCall, CallFailed, Scope.Scope>
}
