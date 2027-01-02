import type { Effect, Scope } from "effect"
import type { Execution, Page, Refusal } from "../ports/page.ts"
import type { AssetDelivery } from "../../domain/asset.ts"

export interface Active {
  readonly id: number
  readonly kind: "watch" | "ask" | "asset"
  readonly scope: Scope.Closeable
  live: boolean
  terminal?: boolean
}
export interface Session {
  /** Connection-owned parent for native request scopes; never exposed to pages. */
  readonly scope: Scope.Closeable
  readonly page: Page
  readonly execution: Execution
  readonly active: Map<number, Active>
  readonly send: (text: string) => void
  readonly assets?: AssetDelivery
  readonly assetAcks: Map<number, { readonly offset: number; armed: boolean; readonly accept: () => void; readonly reject: () => void }>
  readonly finish: (entry: Active) => void
  readonly emit: (message: object) => boolean
  readonly refuse: (entry: Active, refusal: Refusal) => void
  readonly shutdown: () => Effect.Effect<void, unknown>
  closed: boolean
  ready: boolean
  last: number
}
