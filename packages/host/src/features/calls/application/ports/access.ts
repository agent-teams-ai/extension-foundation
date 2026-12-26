import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"

export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
export interface Request {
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
export type Decision =
  | { readonly allowed: true; readonly limits: readonly Json[] }
  | { readonly allowed: false; readonly retry: "after-grant" | "never" }
export interface AccessPort { readonly decide: (request: Request) => Effect.Effect<Decision> }
