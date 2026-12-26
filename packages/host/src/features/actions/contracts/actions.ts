import type { EffectKind, Json, JsonSchema, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { AccessRequest } from "../../access/contracts/access.ts"
import type { Choices, Installation } from "../../installations/contracts/installations.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"

export interface ActivePlugin { readonly installation: Installation; readonly manifest: Manifest }
export interface Conflict { readonly target: string; readonly field?: string; readonly contributions: readonly string[] }
/** `id`: the `add` contribution, stable for order and choices. `contribution` and `plugin`: who draws it now, the replacement if one is chosen. */
export interface PlacedItem { readonly id: string; readonly contribution: string; readonly plugin: string; readonly fields: { readonly [name: string]: Json } }
export interface OperationInfo { readonly input: JsonSchema; readonly output: JsonSchema; readonly long: boolean; readonly effect: EffectKind }
export interface Actions {
  readonly refresh: (area: string, active: readonly ActivePlugin[], choices: Choices) => Effect.Effect<readonly Conflict[]>   // replaces the whole set at once
  readonly run: (request: AccessRequest) => Effect.Effect<Json, CallFailed>   // target: the operation; the caller was already allowed by calls
  readonly items: (area: string, place: string) => readonly PlacedItem[]
  readonly describe: (area: string, operation: string) => OperationInfo | undefined   // undefined: no active plugin opens it
  readonly emit: (area: string, event: { readonly name: string; readonly id: string; readonly data: Json }, cause: Cause) => Effect.Effect<void, CallFailed>
}
