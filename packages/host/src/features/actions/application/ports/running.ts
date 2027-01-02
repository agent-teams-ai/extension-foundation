import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { RootLease } from "./lifetime.ts"
import type { CallFailure } from "./failures.ts"

export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface Cause {
  readonly activity: string
  readonly root: string
  readonly depth: number
  readonly deadline: number
  readonly subject: Subject
}
export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Invocation {
  readonly input?: Json
  readonly next?: (input: Json) => Promise<Json>
  readonly readOnly?: boolean
  readonly authority?: () => boolean
}
export interface CapturedInvocation {
  readonly installationId: string
  (contribution: string, invocation: Invocation, admission: { readonly cause: Cause; readonly lifetime: RootLease; readonly admitted: () => boolean }): Effect.Effect<unknown, CallFailure>
  readonly executionId: string
  readonly current: () => boolean
  readonly release: Effect.Effect<void>
}

export interface Running {
  readonly prepareWait: (key: PluginKey, deadline: number) => { readonly current: () => boolean; readonly wait: Effect.Effect<boolean> } | undefined
  /** Captures one physical runtime before asynchronous authorization. Never redirects to a successor. */
  readonly capture: (key: PluginKey, options: { readonly deadline: number; readonly lifetime?: RootLease }) => CapturedInvocation | undefined
  readonly observe: (key: PluginKey) => { readonly executionId: string; readonly current: () => boolean } | undefined
  readonly status: (key: PluginKey) => "stopped" | "starting" | "running" | "stopping" | "failed"
  readonly invoke: (
    key: PluginKey,
    contribution: string,
    invocation: Invocation,
    admission: { readonly cause: Cause; readonly lifetime: RootLease; readonly admitted: () => boolean },
  ) => Effect.Effect<unknown, CallFailure>
}
