import type { Json, Manifest } from "@extension-foundation/core"
import type { Cause as EffectCause, Effect, Scope } from "effect"
import type { CapturedCall, Admission } from "./invocation.ts"
import type { RuntimeChange, SwitchReport } from "./live.ts"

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
  readonly domainId: string
  readonly generationSequence: number
  readonly installationId: string
  readonly generationId: string
  readonly headRevision: string
  readonly basis: string
  readonly generation: number
  readonly data: string
  readonly previous?: KeptVersion
  readonly later?: KeptVersion
  readonly pending?: PendingSwitch
  readonly receipts?: readonly SwitchReceipt[]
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

/** Host-private call authority. The plugin receives only input/next/readOnly, never this lease. */
export interface InstanceInvocation extends Invocation { readonly lifetime: RootLease }
export interface PluginInstance {
  readonly invoke: (contribution: string, invocation: InstanceInvocation, cause: Cause, signal: AbortSignal) => Promise<unknown>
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
  readonly prepareWait: (deadline: number) => { readonly current: () => boolean; readonly wait: Effect.Effect<boolean> } | undefined
  readonly capture: (deadline: number, lifetime?: RootLease) => CapturedCall | undefined
  readonly observe: () => { readonly executionId: string; readonly current: () => boolean } | undefined
  readonly matches: (value: Installation) => boolean
  readonly hold: (wait: number) => Effect.Effect<boolean, never, Scope.Scope>
  readonly update: (change: RuntimeChange) => Effect.Effect<SwitchReport>
  readonly inspect: (operation: string) => SwitchReport | undefined
  readonly reconcile: (operation: string) => Effect.Effect<SwitchReport | undefined>
  readonly call: (
    contribution: string,
    invocation: Invocation,
    cause: Cause,
    admission: { readonly signal: AbortSignal; readonly admitted: () => boolean; readonly lifetime: Admission["lifetime"] },
  ) => Effect.Effect<unknown, CallFailure>
  /** Refuses new calls at once; resolves when those in flight have ended or been left. */
  readonly close: () => Promise<CleanupReport>
  readonly retired: () => Promise<CleanupReport>
}
export interface OpenRuntime {
  readonly value: Installation
  readonly generationId: string
  readonly headRevision: string
  readonly basis: string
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
export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface Background {
  readonly rootLifetime: { readonly open: (area: string, root: string) => Effect.Effect<RootLease, unknown> }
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
  readonly bindPorts: (value: Installation, ports: Ports) => Ports
  readonly retain: (value: Installation) => Effect.Effect<void, StartFailure, Scope.Scope>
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
  /** Identity of the resource build, not a second selected head. */
  readonly initial: Pick<Installation, "installationId" | "generationId" | "headRevision" | "digest">
  state: "starting" | "running" | "stopping" | "failed"
  failedCleanup?: CleanupReport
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

export interface Head { readonly generationId: string; readonly revision: string }
export interface KeptVersion {
  readonly version: string; readonly digest: string; readonly source: string; readonly data: string; readonly at: number
}
/** The inert publication grammar; native LMU handles remain in running. */
export interface SelectionRequest {
  readonly domainId: string; readonly attemptId: string; readonly basis: string
  readonly expectedHead?: Head
  readonly candidate: {
    readonly generationId: string; readonly closureId: string
    readonly contract: { readonly id: string; readonly revision: string }
    readonly profile: "cooperative-operation-v1"
  }
}
export interface OperationBinding {
  readonly operation: string; readonly by: Subject
  readonly action: "install" | "update" | "rollback" | "remove"
  readonly choice: string; readonly acceptedAt: number; readonly expiresAt: number
}
export type SelectionProposal = Omit<Installation, "revision" | "pending" | "receipts" | "generationSequence">
export interface PendingSwitch {
  readonly binding: OperationBinding; readonly installationId: string
  readonly stageClaimed?: true
  readonly payload: string; readonly successorBasis: string
  readonly request: SelectionRequest; readonly owner: string; readonly basis: string
  readonly target?: KeptVersion
  readonly selection?: SelectionProposal
}
export type PendingDraft = Omit<PendingSwitch, "owner" | "binding" | "payload" | "successorBasis" | "stageClaimed"> & {
  readonly binding: Omit<OperationBinding, "acceptedAt" | "expiresAt">
}
export type SwitchReceipt = {
  readonly binding: OperationBinding; readonly installationId: string; readonly request: SelectionRequest; readonly payload: string
} & (
  | { readonly status: "committed"; readonly previousHead?: Head; readonly head?: Head }
  | { readonly status: "rejected"; readonly previousHead?: Head; readonly reason: string }
)
