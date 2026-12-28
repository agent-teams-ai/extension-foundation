import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Ask, Watched } from "../../domain/messages.ts"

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
  readonly ask: (request: Ask) => Effect.Effect<Json, unknown, Scope.Scope>
  readonly clear: () => void
}
export interface Execution {
  readonly fork: (work: Effect.Effect<void, unknown>) => void
  readonly run: (work: Effect.Effect<void, unknown>) => Promise<void>
  readonly refusal: (error: unknown) => Refusal
  readonly report: (code: string) => void
  readonly failure: (code: string) => unknown
  readonly released: () => void
}
