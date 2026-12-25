import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Cause } from "../../plugin-instance/contracts/instance-factory.ts"

export interface AccessRequest { readonly area: string; readonly target: string; readonly input: Json; readonly caller?: string; readonly cause: Cause }
export interface Access { readonly decide: (request: AccessRequest) => Effect.Effect<"allowed" | "denied"> }
