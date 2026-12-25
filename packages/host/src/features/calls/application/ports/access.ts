import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"

export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface Request {
  readonly area: string
  readonly target: string
  readonly input: Json
  readonly caller?: string
  readonly cause: {
    readonly activity: string
    readonly root: string
    readonly depth: number
    readonly deadline: number
    readonly subject: Subject
  }
}
export interface AccessPort { readonly decide: (request: Request) => Effect.Effect<"allowed" | "denied"> }
