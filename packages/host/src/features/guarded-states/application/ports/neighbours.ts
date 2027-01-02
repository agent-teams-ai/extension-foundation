import type { Json } from "@extension-foundation/core"
import type { Cause as EffectCause, Effect, Scope } from "effect"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface Caller {
  readonly plugin: string
  readonly version: string
  readonly contribution: string
}
export interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}
export interface Cause {
  readonly activity: string
  readonly root: string
  readonly depth: number
  readonly deadline: number
  readonly subject: Subject
}
export interface StateRef {
  readonly installation?: { readonly installationId: string; readonly generationId: string; readonly data: string }
  readonly key: PluginKey
  readonly state: string
  readonly subject: Subject
  readonly itemKey?: Json
}
export interface StateValue {
  readonly revision: number
  readonly value: Json
  readonly activity: string | undefined
}

export type StorageFailure = EffectCause.YieldableError & {
  readonly _tag: "StorageFailed"
  readonly cause: unknown
}
export type RevisionFailure = EffectCause.YieldableError & {
  readonly _tag: "RevisionChanged"
  readonly target: string
}
export type ValueFailure = EffectCause.YieldableError & {
  readonly _tag: "InvalidValue"
  readonly target: string
  readonly problems: readonly string[]
}
/** Only the state owner can identify malformed persisted data for a checked binding. */
export type StateCorruptionFailure = EffectCause.YieldableError & {
  readonly _tag: "StateCorrupt"
  readonly target: string
}
export type CallFailure = EffectCause.YieldableError & {
  readonly _tag: "CallFailed"
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
}

export interface ResolvedState { readonly ref: StateRef & { readonly installation: { readonly installationId: string; readonly generationId: string; readonly data: string } }; readonly object?: ObjectId }
export interface States {
  readonly resolve: (ref: StateRef) => Effect.Effect<ResolvedState, StorageFailure | ValueFailure>
  readonly read: (ref: StateRef) => Effect.Effect<StateValue, StorageFailure | ValueFailure | StateCorruptionFailure>
  readonly write: (
    ref: StateRef,
    change: { readonly value: Json; readonly activity: string; readonly expected?: number; readonly authorize?: () => Effect.Effect<void, StorageFailure | ValueFailure> },
  ) => Effect.Effect<StateValue, StorageFailure | ValueFailure | RevisionFailure>
  readonly watch: (
    ref: StateRef,
    listener: () => void,
  ) => Effect.Effect<{ readonly read: () => StateValue }, StorageFailure | ValueFailure, Scope.Scope>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, StorageFailure>
  readonly objectOf: (ref: StateRef) => Effect.Effect<ObjectId | undefined, StorageFailure | ValueFailure>
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, StorageFailure>
}

export interface Rights {
  readonly may: (
    subject: Subject,
    area: string,
    questions: readonly { readonly action: string; readonly effect: "read" | "change"; readonly object: ObjectId }[],
  ) => Promise<readonly boolean[]>
}

export interface Access {
  readonly decide: (request: {
    readonly area: string
    readonly target: string
    readonly input: Json
    readonly caller: Caller
    readonly cause: Cause
  }) => Effect.Effect<
    { readonly allowed: true } | { readonly allowed: false; readonly retry: "after-grant" | "never" }
  >
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly value: (target: string, problems: readonly string[]) => ValueFailure
  readonly call: (code: string, retry: CallFailure["retry"]) => CallFailure
}

export interface Changes { readonly changes: (area: string, listener: () => void) => Effect.Effect<void, never, Scope.Scope> }
