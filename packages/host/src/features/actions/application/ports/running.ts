import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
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
}
export interface Running {
  readonly status: (key: PluginKey) => "stopped" | "starting" | "running" | "stopping" | "failed"
  readonly invoke: (
    key: PluginKey,
    contribution: string,
    invocation: Invocation,
    cause: Cause,
  ) => Effect.Effect<unknown, CallFailure>
}
