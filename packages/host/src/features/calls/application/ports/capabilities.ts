import type { Json, JsonSchema } from "@extension-foundation/core"
import type { Caller, Subject } from "./access.ts"

export interface CapabilitiesPort {
  readonly list: () => readonly { readonly id: string; readonly input: JsonSchema; readonly output: JsonSchema }[]
  readonly run: (id: string, input: Json, origin: {
    readonly activity: string
    readonly subject: Subject
    readonly signal: AbortSignal
    readonly area: string
    readonly caller?: Caller
    readonly limits: readonly Json[]
  }) => Promise<Json>
}
