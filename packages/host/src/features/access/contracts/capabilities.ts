import type { DescribedCapability, Json } from "@extension-foundation/core"
import type { Subject } from "../../installations/contracts/subject.ts"

// Declared here and not in `access.ts`: the types of the application must not reach Effect.
export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
/** No `importance`: important. `parts`: a group. */
export interface CapabilityInfo extends DescribedCapability { readonly importance?: "ordinary" | "important"; readonly parts?: readonly string[] }
export interface CapabilityOrigin {
  readonly activity: string; readonly subject: Subject; readonly signal: AbortSignal; readonly area: string
  readonly caller?: Caller; readonly limits: readonly Json[]                       // empty: no limit; else the input has to fit one of them
}
export interface Capabilities {
  readonly list: () => readonly CapabilityInfo[]                                            // fixed for the life of the Host
  readonly run: (id: string, input: Json, origin: CapabilityOrigin) => Promise<Json>
}
