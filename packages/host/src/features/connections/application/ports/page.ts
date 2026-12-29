import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Ask, AssetRequest, Watched } from "../../domain/messages.ts"
import type { PluginFile } from "@extension-foundation/core"
import type { ClaimScope } from "../../domain/asset.ts"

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
  readonly assetFile: (request: AssetRequest) => Effect.Effect<PluginFile, unknown>
  readonly claimFile: (request: AssetRequest, scope: ClaimScope) => Effect.Effect<PluginFile, unknown>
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
