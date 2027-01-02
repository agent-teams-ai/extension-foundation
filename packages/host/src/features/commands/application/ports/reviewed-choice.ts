import type { Effect } from "effect"
import type { Guarding } from "../records/guard.ts"
import type { ActivePlugin } from "./runtime.ts"
import type { Installations, PluginKey, Selection } from "./records.ts"
import type { StorageFailure } from "./failures.ts"

export interface ChoiceWiring extends Guarding {
  readonly neighbours: { readonly actions: { readonly replacementEligible: (area: string, active: readonly ActivePlugin[], target: string, contribution: string) => boolean } }
  readonly installations: Installations
  readonly selection: Pick<Selection, "observe">
  readonly custody: {
    readonly share: <A, E, R>(key: PluginKey, use: Effect.Effect<A, E, R>) => Effect.Effect<A, E | StorageFailure, R>
  }
}
