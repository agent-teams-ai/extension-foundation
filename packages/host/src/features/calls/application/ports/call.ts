import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Refusal } from "../../domain/call-order.ts"
import type { AccessPort } from "./access.ts"
import type { ActionsPort } from "./actions.ts"
import type { CapabilitiesPort } from "./capabilities.ts"
import type { HistoryPort } from "./history.ts"

/** What this layer reads of the errors of the published contract, which it does not import. */
export interface CallFailureShape {
  readonly code: string
  readonly detail?: Json
}

export interface Deadline {
  readonly passed: (at: number) => Effect.Effect<boolean>
  readonly after: (milliseconds: number) => Effect.Effect<number>
  /** Interrupts `work` at `at` and fails with `late` instead. */
  readonly within: <A, E, L>(work: Effect.Effect<A, E>, at: number, late: () => L) => Effect.Effect<A, E | L>
}

export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface CallDependencies<Failure> {
  readonly now: () => number
  readonly rootLifetime: { readonly open: (area: string, root: string) => Effect.Effect<RootLease, unknown> }
  readonly actions: ActionsPort<Failure>
  readonly access: AccessPort
  readonly capabilities: CapabilitiesPort
  readonly history: HistoryPort
  readonly deadline: Deadline
  readonly newActivity: () => string
  readonly refused: (refusal: Refusal) => Failure
  /** Long work lives here, not in the fiber of its caller. */
  readonly scope: Scope.Scope
}
