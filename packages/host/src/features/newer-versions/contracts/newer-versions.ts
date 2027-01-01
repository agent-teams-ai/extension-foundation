import type { Effect } from "effect"
import type { Installation } from "../../installations/contracts/installations.ts"
export interface Newer { readonly plugin: string; readonly version: string; readonly source: string; readonly at: number }
export interface NewerVersions {
  readonly find: (installed: readonly Installation[]) => Effect.Effect<{ readonly items: readonly Newer[]; readonly failed: readonly string[] }>
}
