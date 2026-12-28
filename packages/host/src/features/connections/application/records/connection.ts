import type { Effect, Scope } from "effect"
import type { Execution, Page, Refusal } from "../ports/page.ts"

export interface Active {
  readonly id: number
  readonly kind: "watch" | "ask"
  readonly scope: Scope.Closeable
  live: boolean
}
export interface Session {
  readonly page: Page
  readonly execution: Execution
  readonly active: Map<number, Active>
  readonly send: (text: string) => void
  readonly finish: (entry: Active) => void
  readonly emit: (message: object) => boolean
  readonly refuse: (entry: Active, refusal: Refusal) => void
  readonly shutdown: () => Effect.Effect<void, unknown>
  closed: boolean
  ready: boolean
  last: number
}
