import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"

export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
export interface Request {
  readonly installationId?: string
  readonly area: string
  readonly target: string
  readonly input: Json
  readonly caller?: Caller
  readonly cause: {
    readonly activity: string
    readonly root: string
    readonly depth: number
    readonly deadline: number
    readonly subject: Subject
  }
}
export interface Allowed {
  readonly allowed: true
  readonly limits: readonly Json[]
  readonly objects: "every" | readonly { readonly type: string; readonly id: readonly string[] }[]
}
export type Decision =
  | Allowed
  | { readonly allowed: false; readonly retry: "after-grant" | "never" }
export interface AccessPort {
  readonly decide: (request: Request, authority?: () => boolean) => Effect.Effect<Decision>
  readonly visible: (
    request: Request,
    rows: readonly { readonly type: string; readonly id: readonly string[] }[],
  ) => Effect.Effect<readonly boolean[]>
}
