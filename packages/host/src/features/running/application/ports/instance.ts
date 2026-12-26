import type { Json, Manifest } from "@extension-foundation/core"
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
export interface Installation {
  readonly key: PluginKey
  readonly revision: number
  readonly version: string
  readonly digest: string
  readonly source: string
  readonly enabled: boolean
  readonly runsAs: Subject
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
  readonly readOnly?: boolean
}
export interface CleanupReport {
  readonly complete: boolean
  readonly settled: boolean
  readonly debts: readonly unknown[]
}

export type StartReason = "failed" | "already-running" | "stopped" | "stopping"
export type StartFailure = EffectCause.YieldableError & {
  readonly _tag: "StartFailed"
  readonly reason: StartReason
  readonly cause?: unknown
}
export type CallFailure = EffectCause.YieldableError & {
  readonly _tag: "CallFailed"
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  readonly detail?: Json
}

/** Makes the errors of the published contract, which this layer does not import. */
export interface Failures {
  readonly start: (reason: StartReason, cause?: unknown) => StartFailure
  readonly isStart: (error: unknown) => error is StartFailure
  readonly call: (code: string, retry: CallFailure["retry"]) => CallFailure
  readonly isCall: (error: unknown) => error is CallFailure
}

export interface PluginInstance {
  readonly invoke: (contribution: string, invocation: Invocation, cause: Cause, signal: AbortSignal) => Promise<unknown>
}
export interface InstanceFactory<Ports> {
  readonly create: (value: Installation, manifest: Manifest, ports: Ports) => Effect.Effect<PluginInstance, StartFailure, Scope.Scope>
}
export type Build = Effect.Effect<PluginInstance, StartFailure, Scope.Scope>
export interface InstanceOwner {
  readonly prepare: () => Promise<PluginInstance>
  readonly close: () => Promise<CleanupReport>
}

export interface PluginRuntime {
  readonly call: (
    contribution: string,
    invocation: Invocation,
    cause: Cause,
    plugin: AbortSignal,
  ) => Effect.Effect<unknown, CallFailure>
  /** Refuses new calls at once; resolves when those in flight have ended or been left. */
  readonly close: () => Promise<unknown>
}
export interface OpenRuntime {
  readonly domainId: string
  readonly digest: string
  readonly instance: PluginInstance
  readonly owner: InstanceOwner
  readonly build: Build
  /** Calls left behind: each stays here until its code finishes. */
  readonly abandoned: Set<unknown>
}

export interface ScheduledRun {
  readonly every: number
  readonly alive: () => boolean
  /** One run: whose it is and what happened is decided by the application layer. */
  readonly run: (activity: string, deadline: number) => Effect.Effect<void>
}

export interface Caller {
  readonly plugin: string
  readonly version: string
  readonly contribution: string
}
/** What the Host needs to know about a background run. */
export interface Background {
  readonly rights: {
    readonly background: (area: string, plugin: string, installedBy: Subject) => Promise<Subject | undefined>
  }
  readonly history: {
    readonly start: (line: {
      readonly area: string
      readonly activity: string
      readonly root: string
      readonly subject: Subject
      readonly caller: Caller
      readonly target: string
      readonly effect: "change"
      readonly objects: readonly never[]
    }) => Effect.Effect<void, unknown>
    readonly finish: (activity: string, result: { readonly code: string }) => Effect.Effect<unknown>
  }
  readonly diagnostics: {
    readonly record: (
      area: string,
      entry: { readonly code: string; readonly contribution: string; readonly activity: string },
    ) => Effect.Effect<void>
  }
}

export interface Engine<Ports> {
  readonly failures: Failures
  readonly factory: InstanceFactory<Ports>
  readonly background: Background
  readonly openOwner: (build: Build) => InstanceOwner
  /** Throws if it did not take ownership of the instance. */
  readonly openRuntime: (options: OpenRuntime) => PluginRuntime
  /** Milliseconds of an `every` field, `undefined` if it is not one. */
  readonly interval: (every: unknown) => number | undefined
  readonly schedule: (run: ScheduledRun) => Effect.Effect<void>
}

export interface PluginRecord {
  state: "starting" | "running" | "stopping" | "failed"
  readonly owner: InstanceOwner
  readonly controller: AbortController
  readonly abandoned: Set<unknown>
  runtime?: PluginRuntime
  stopping?: Promise<CleanupReport>
}
export interface Plugins<Ports> extends Engine<Ports> {
  readonly records: Map<string, PluginRecord>
  phase: "open" | "closing" | "closed"
}
