import type { EffectKind, Json, JsonSchema } from "@extension-foundation/core"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface CapabilityInfo { readonly id: string; readonly effect: EffectKind; readonly input: JsonSchema; readonly output: JsonSchema; readonly contract: string }
export interface Capabilities {
  readonly list: () => readonly CapabilityInfo[]                                            // fixed for the life of the Host
  readonly run: (id: string, input: Json, origin: { readonly activity: string; readonly subject: Subject; readonly signal: AbortSignal }) => Promise<Json>
}
