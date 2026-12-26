import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { manages, ownerName } from "../records/guard.ts"
import type { Grant, Item, Question } from "../ports/permissions.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

/** What the plugin asks for now, and what was answered: everyone's own, and all of it for who manages the area. */
export function readPermissions<Held extends Grant, Open extends Question, Entry, Listed extends Item>(
  deciding: Deciding<Held, Open, Entry, Listed>,
  state: AreaState,
  { plugin, by }: { readonly plugin: string; readonly by: Subject },
) {
  return Effect.gen(function* () {
    const key = yield* installed(deciding, state.area, plugin)
    const may = yield* manages(deciding, state.area, by)
    const held = yield* deciding.permissions.grants.of(key)
    const visible = (whom: string) => may || whom === "everyone" || whom === ownerName(by)
    return {
      items: deciding.neighbours.summary.of(state.active, state.choices).get(plugin) ?? [],
      grants: held.grants.filter((grant) => visible(grant.for)),
      trusted: held.trusted.filter(visible),
    }
  })
}
