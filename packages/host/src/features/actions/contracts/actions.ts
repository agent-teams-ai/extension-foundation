import type { RootLease } from "../../root-lifetime/contracts/lifetime.ts"
import type { EffectKind, Json, JsonSchema, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { AccessRequest } from "../../access/contracts/access.ts"
import type { Choices, Installation } from "../../installations/contracts/installations.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"
import type { Conflict, PlacedItem } from "./items.ts"
import type { CleanupReport } from "../../running/contracts/report.ts"

export type { Conflict, PlacedItem } from "./items.ts"
export interface ActivePlugin { readonly installation: Installation; readonly manifest: Manifest }
export interface OperationInfo { readonly input: JsonSchema; readonly output: JsonSchema; readonly long: boolean; readonly effect: EffectKind }
export interface CapturedOperation {
  readonly shape: { readonly input: string; readonly output: string }
  readonly current: () => boolean
  readonly finalize?: (value: Json) => Json
  readonly run: (request: AccessRequest, lifetime: RootLease) => Effect.Effect<Json, CallFailed>
  readonly release: Effect.Effect<void>
}
export interface Actions {
  readonly replacementEligible: (area: string, active: readonly ActivePlugin[], target: string, contribution: string) => boolean
  /** Prepare a bounded pre-capture wait for the current plan, without acquiring call authority. */
  readonly prepareWait: (request: AccessRequest) => { readonly current: () => boolean; readonly wait: Effect.Effect<boolean> } | undefined
  /** Capture the exact plan and physical participants before asynchronous authorization. */
  readonly capture: (request: AccessRequest, options?: { readonly lifetime?: RootLease }) => CapturedOperation | undefined
  readonly close: Effect.Effect<CleanupReport>
  /** `idle`: enabled plugins that do not run now; their stored deliveries are held. */
  /** Builds one candidate and revokes superseded admissions before publication can await. */
  readonly prepare: (area: string, active: readonly ActivePlugin[], choices: Choices, idle: ReadonlySet<string>) => {
    readonly publish: Effect.Effect<readonly Conflict[]>
  }
  /** Resumes delivery only after the area change permit was released. */
  readonly resume: (area: string) => Effect.Effect<void>
  readonly run: (request: AccessRequest) => Effect.Effect<Json, CallFailed>   // the caller was already allowed by calls
  readonly items: (area: string, place: string) => readonly PlacedItem[]
  readonly describe: (area: string, operation: string) => OperationInfo | undefined   // undefined: no active plugin opens it
  readonly emit: (area: string, event: { readonly name: string; readonly id: string; readonly data: Json }, cause: Cause) => Effect.Effect<void, CallFailed>
}
