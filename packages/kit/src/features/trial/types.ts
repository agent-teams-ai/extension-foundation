import type { Json } from "@extension-foundation/core"
import type { Answer, ProjectExecution } from "../authoring/index.ts"

export interface TryRequest extends ProjectExecution {
  readonly folder: string
  /** Filename of a JSON plan; no plan runs each own operation and schedule once. */
  readonly plan?: string | undefined
  readonly with?: readonly string[] | undefined
}
/** Plain wire data; Kit deliberately has no import of Host, including types. */
export interface TryAnswer extends Answer {
  readonly steps: readonly Json[]
  readonly omitted: { readonly steps: number; readonly entries: number }
  readonly profile: "trusted-local-project"
  readonly permissions: "simulated-session" | "ask"
}
