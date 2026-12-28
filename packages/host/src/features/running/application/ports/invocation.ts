import type { Effect } from "effect"
import type { CallFailure, Cause, Invocation } from "./instance.ts"

export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface Admission {
  readonly cause: Cause
  readonly admitted: () => boolean
  readonly lifetime: RootLease
}
export type CapturedCall = ((contribution: string, invocation: Invocation, admission: Admission) => Effect.Effect<unknown, CallFailure>) & {
  readonly installationId: string
  readonly executionId: string
  readonly current: () => boolean
  readonly release: Effect.Effect<void>
}
