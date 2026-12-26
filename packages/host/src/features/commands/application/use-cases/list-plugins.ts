import { Effect } from "effect"
import type { Because } from "../../domain/select-active.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Problem } from "../ports/permissions.ts"
import type { Installation, Installations } from "../ports/records.ts"
import { readArea } from "./read-area.ts"

export interface PluginView {
  readonly plugin: string
  readonly version: string
  readonly revision: number
  readonly enabled: boolean
  readonly status: "running" | "failed" | "waiting" | "disabled" | "broken"
  readonly because?: Because
  readonly problems: readonly Problem[]
}

const viewOf = (state: AreaState, item: Installation, broken: boolean): PluginView => {
  const { key, version, revision, enabled } = item
  const plugin = key.plugin
  const view = { plugin, version, revision, enabled, problems: state.problems.get(plugin) ?? [] }
  if (broken) {
    return { ...view, status: "broken", because: { reason: "broken", plugin } }
  }
  if (state.running.has(plugin)) {
    return { ...view, status: "running" }
  }
  const because = state.inactive.get(plugin) ?? { reason: "disabled", plugin }
  const own = because.plugin === plugin && (because.reason === "failed" || because.reason === "disabled")
  const status = own ? (because.reason === "failed" ? "failed" : "disabled") : "waiting"
  return { ...view, status, because }
}

/** Every record of the area, those that cannot be read too. */
export function listPlugins(installations: Installations, state: AreaState) {
  return Effect.gen(function* () {
    const listing = yield* readArea(installations, state.area)
    const readable = new Set(listing.items.map((item) => item.key.plugin))
    const views = listing.items.map((item) => viewOf(state, item, listing.broken.has(item.key.plugin)))
    const unreadable = [...listing.broken]
      .filter((plugin) => !readable.has(plugin))
      .map((plugin): PluginView => ({
        plugin, version: "", revision: 0, enabled: false, problems: [], status: "broken", because: { reason: "broken", plugin },
      }))
    return [...views, ...unreadable].toSorted((left, right) => (left.plugin < right.plugin ? -1 : 1))
  })
}
