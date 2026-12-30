import type { Json } from "@extension-foundation/core"
import type { Cause as EffectCause, Effect, Exit } from "effect"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface Installation {
  readonly key: PluginKey
  readonly digest: string
  readonly installationId: string
}
export interface CapturedInstallationKey extends PluginKey { readonly installationId: string }
export interface Cause {
  readonly activity: string
  readonly root: string
  readonly depth: number
  readonly deadline: number
  readonly subject: Subject
}
export interface Invocation {
  readonly input?: Json
  readonly next?: (input: Json) => Promise<Json>
  readonly readOnly?: boolean
  readonly authority?: () => boolean
}
export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface InstanceInvocation extends Invocation { readonly lifetime: RootLease }
export interface CallScope { readonly cause: Cause; readonly lifetime: RootLease; readonly installationId: string; readonly authority?: () => boolean }
export type CallFailure = EffectCause.YieldableError & {
  readonly _tag: "CallFailed"
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  readonly detail?: Json
}
export interface StateRef {
  readonly key: PluginKey
  readonly state: string
  readonly subject: Subject
  readonly itemKey?: Json
}
export interface StateValue {
  readonly revision: number
  readonly value: Json
}
export interface States {
  readonly read: (ref: StateRef) => Effect.Effect<StateValue, unknown>
  readonly write: (
    ref: StateRef,
    change: { readonly value: Json; readonly activity: string; readonly expected?: number },
  ) => Effect.Effect<StateValue, unknown>
}
export interface Caller {
  readonly plugin: string
  readonly version: string
  readonly contribution: string
}
export interface Ports {
  readonly call: (caller: Caller, target: string, input: Json, scope: CallScope) => Effect.Effect<Json, CallFailure>
  readonly states: States
  readonly readForeign: (
    caller: Caller,
    state: string,
    itemKey: Json | undefined,
    cause: Cause,
  ) => Effect.Effect<Json, CallFailure>
  readonly settings: (key: CapturedInstallationKey, subject: Subject) => Effect.Effect<Settings, unknown>
}
export type Settings = { readonly [name: string]: Json }
export interface Files {
  readonly load: (digest: string, path: string) => Promise<unknown>
}

/** Runs an Effect of a port for a promise of the plugin, in the context the instance was built in. */
export type Run = <A, E>(effect: Effect.Effect<A, E>, signal?: AbortSignal) => Promise<Exit.Exit<A, E>>

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly call: (code: string, retry: CallFailure["retry"], detail?: Json) => CallFailure
  readonly isCall: (error: unknown) => error is CallFailure
  /** A failed storage may answer later; anything else does not. */
  readonly isStorage: (error: unknown) => boolean
  /** The only storage failure that is retried. */
  readonly isRevisionChanged: (error: unknown) => boolean
}

export interface PluginInstance {
  readonly invoke: (contribution: string, invocation: InstanceInvocation, cause: Cause, signal: AbortSignal) => Promise<unknown>
}
