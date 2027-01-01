import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { draftsOf } from "../../domain/requested-grants.ts"
import type { Current, Draft, Requested } from "../../domain/requested-grants.ts"
import type { AreaState } from "../records/area-state.ts"
import { note, ownerName, refuse, requireManage, requirePerson } from "../records/guard.ts"
import type { Grant } from "../ports/permissions.ts"
import type { PluginKey, Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

export interface Allowing {
  readonly plugin: string
  readonly wanted: readonly Requested[]
  readonly by: Subject
}

const currentOf = (deciding: Deciding, state: AreaState, key: PluginKey, by: Subject) =>
  Effect.gen(function* () {
    const items = deciding.neighbours.summary.of(state.active, state.choices).get(key.plugin) ?? []
    const active = state.active.find((entry) => entry.installation.key.plugin === key.plugin)
    // Settings are read only when a limit names one.
    const limited = items.some((item) => item.only !== undefined)
    const settings: { readonly [name: string]: Json } = limited ? yield* deciding.permissions.settings.read(key, by) : {}
    const groups = new Map(deciding.capabilities.list().flatMap((entry) =>
      entry.parts === undefined ? [] : [[entry.id, entry.parts] as const]))
    return { items, contributions: active?.manifest.contributes ?? [], groups, settings } satisfies Current
  })

// What the person decided, one line for what was asked, before any grant exists.
const written = (deciding: Deciding, state: AreaState, { plugin, wanted, by }: Allowing) =>
  Effect.forEach(wanted, ({ target, object }) => {
    const objects = object === "every" ? [] : [object]
    return note(deciding, { area: state.area, plugin, by, what: "allow", target, objects })
  }, { discard: true })

/** Gives grants without a question, as installing a plugin or a settings screen does. */
export function allow(deciding: Deciding, state: AreaState, allowing: Allowing) {
  return Effect.gen(function* () {
    const { plugin, wanted, by } = allowing
    yield* requirePerson(deciding, by)
    const key = yield* installed(deciding, state.area, plugin)
    if (wanted.some((entry) => entry.everyone === true)) {
      yield* requireManage(deciding, state.area, by)
    }
    const current = yield* currentOf(deciding, state, key, by)
    const drafted: (Draft & Pick<Grant, "for" | "lasts">)[] = []
    for (const entry of wanted) {
      const drafts = draftsOf(entry, current)
      if (drafts === undefined) {
        return yield* refuse(deciding, "bad-value")
      }
      const whom = entry.everyone === true ? "everyone" : ownerName(by)
      drafted.push(...drafts.map((draft) => ({ ...draft, for: whom, lasts: entry.lasts })))
    }
    yield* written(deciding, state, allowing)
    const at = yield* Clock.currentTimeMillis
    const given = { kind: by.kind, id: by.id }
    const grants = drafted.map((draft): Grant => ({
      ...draft, id: deciding.newActivity(), answer: "yes", by: given, at,
    }))
    yield* deciding.permissions.grants.add(key, grants, "direct")
  })
}
