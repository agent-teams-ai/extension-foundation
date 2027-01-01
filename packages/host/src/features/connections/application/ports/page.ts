import type { Json, PluginFile } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Ask, AssetRequest, Watched } from "../../domain/messages.ts"

export class SourceAnswer {
  readonly reference: string
  readonly value: Json
  readonly current: () => boolean
  constructor(reference: string, value: Json, current: () => boolean) {
    this.reference = reference
    this.value = value
    this.current = current
  }
}
export type PageAnswer = Json | SourceAnswer

export interface Refusal {
  readonly code: string
  readonly retry: "never" | "later" | "after-grant"
  readonly detail?: Json
}
export interface TopicObserver {
  readonly changed: () => void
  readonly value: (value: Json) => void
  readonly refused: (error: unknown) => void
}
/** The outer adapter binds this port to the authenticated area and subject once. */
export interface Page {
  readonly read: (topic: Watched) => Effect.Effect<Json, unknown>
  readonly observe: (topic: Watched, observer: TopicObserver) => Effect.Effect<void, unknown, Scope.Scope>
  readonly ask: (request: Ask) => Effect.Effect<PageAnswer, unknown, Scope.Scope>
  readonly assetFile: (request: AssetRequest) => Effect.Effect<PluginFile, unknown>
  readonly claimFile: (request: AssetRequest) => Effect.Effect<PluginFile, unknown>
  readonly sourceCurrent: (reference: string) => boolean
  readonly onSourceRevoked: (listener: (reference: string) => void) => () => void
  readonly clear: () => void
}
export interface Execution {
  readonly newClaim: () => string
  readonly resourceUnavailable: (error: unknown) => boolean
  readonly fork: (work: Effect.Effect<void, unknown>) => void
  readonly run: <A>(work: Effect.Effect<A, unknown>) => Promise<A>
  readonly refusal: (error: unknown) => Refusal
  readonly report: (code: string) => void
  readonly failure: (code: string, retry?: "never" | "later" | "after-grant") => unknown
  readonly released: () => void
}
