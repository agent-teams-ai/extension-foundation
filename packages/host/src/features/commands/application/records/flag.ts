import { Effect } from "effect"
import type { AreaState } from "./area-state.ts"
import type { Starting } from "./cause.ts"
import type { Failures } from "../ports/failures.ts"
import type { Installations, PluginData } from "../ports/records.ts"
import type { Neighbours } from "../ports/runtime.ts"

export interface Changing<Ports, Relations, Entry> extends Starting {
  readonly installations: Installations
  readonly neighbours: Neighbours<Ports, Relations, Entry>
  readonly data: PluginData
  readonly failures: Failures
}
export interface Target {
  readonly plugin: string
  readonly revision: number
}

/** Stores the flag at the revision the caller saw, or refuses. */
export const flag = <Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  { plugin, revision, enabled }: Target & { readonly enabled: boolean },
) =>
  Effect.gen(function* () {
    const { installations, failures } = changing
    const current = yield* installations.get({ area: state.area, plugin })
    if (current === undefined) {
      return yield* Effect.fail(failures.notFound(plugin))
    }
    return yield* installations.save({ ...current, enabled, revision })
  })
