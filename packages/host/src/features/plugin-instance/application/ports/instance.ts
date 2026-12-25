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
}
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
}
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
/** A failed storage call. Only a `RevisionChanged` one is retried. */
export interface StorageFailure {
  readonly _tag: string
}
export interface States {
  readonly read: (ref: StateRef) => Effect.Effect<StateValue, StorageFailure>
  readonly write: (
    ref: StateRef,
    change: { readonly value: Json; readonly activity: string; readonly expected?: number },
  ) => Effect.Effect<StateValue, StorageFailure>
}
export interface Ports {
  readonly call: (caller: PluginKey, target: string, input: Json, cause: Cause) => Effect.Effect<Json, CallFailure>
  readonly states: States
}
export interface Files {
  readonly load: (digest: string, path: string) => Promise<unknown>
}

/** Runs an Effect of a port for a promise of the plugin, in the context the instance was built in. */
export type Run = <A, E>(effect: Effect.Effect<A, E>, signal?: AbortSignal) => Promise<Exit.Exit<A, E>>

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly call: (code: string, retry: CallFailure["retry"], detail?: Json) => CallFailure
  readonly isCall: (error: unknown) => error is CallFailure
}

export interface PluginInstance {
  readonly invoke: (contribution: string, invocation: Invocation, cause: Cause, signal: AbortSignal) => Promise<unknown>
}
