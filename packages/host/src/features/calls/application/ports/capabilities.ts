import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import type { ObjectSpec } from "../../domain/touched.ts"
import type { Caller, Subject } from "./access.ts"

export interface CapabilitiesPort {
  readonly list: () => readonly {
    readonly id: string
    readonly effect: EffectKind
    readonly input: JsonSchema
    readonly output: JsonSchema
    readonly object?: ObjectSpec
    readonly returns?: ObjectSpec
    readonly listed?: true
  }[]
  readonly run: (id: string, input: Json, origin: {
    readonly installationId?: string
    readonly activity: string
    readonly subject: Subject
    readonly signal: AbortSignal
    readonly area: string
    readonly caller?: Caller
    readonly limits: readonly Json[]
  }) => Promise<Json>
}
