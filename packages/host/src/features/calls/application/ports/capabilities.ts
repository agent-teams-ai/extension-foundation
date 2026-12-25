import type { Json, JsonSchema } from "@extension-foundation/core"
import type { Subject } from "./access.ts"

export interface CapabilitiesPort {
  readonly list: () => readonly { readonly id: string; readonly input: JsonSchema; readonly output: JsonSchema }[]
  readonly run: (id: string, input: Json, origin: {
    readonly activity: string
    readonly subject: Subject
    readonly signal: AbortSignal
  }) => Promise<Json>
}
