import { Effect } from "effect"
import type { AreaState } from "./area-state.ts"
import type { Starting } from "./cause.ts"
import type { Guarding } from "./guard.ts"
import type { Permissions } from "../ports/permissions.ts"
import type { Installations, PluginData } from "../ports/records.ts"
import type { Neighbours } from "../ports/runtime.ts"

export interface Changing<Ports, Relations, Entry> extends Starting, Guarding {
  readonly installations: Installations
  readonly neighbours: Neighbours<Ports, Relations, Entry>
  readonly data: PluginData
  readonly permissions: Permissions
}
export interface Target {
  readonly plugin: string
  readonly revision: number
}

/** The installation at the revision the caller saw, or a refusal. */
export const seen = <Ports, Relations, Entry>(
  { installations, failures }: Changing<Ports, Relations, Entry>,
  area: string,
  { plugin, revision }: Target,
) =>
  Effect.gen(function* () {
    const current = yield* installations.get({ area, plugin })
    if (current === undefined) {
      return yield* Effect.fail(failures.notFound(plugin))
    }
    if (current.revision !== revision) {
      return yield* Effect.fail(failures.revision(plugin))
    }
    return current
  })

/** Stores the flag at the revision the caller saw, or refuses. */
export const flag = <Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  { plugin, revision, enabled }: Target & { readonly enabled: boolean },
) =>
  Effect.flatMap(seen(changing, state.area, { plugin, revision }), (current) =>
    changing.installations.save({ ...current, enabled, revision }))
