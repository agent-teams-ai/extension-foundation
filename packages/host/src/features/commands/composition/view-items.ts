import { Effect } from "effect"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { HostError } from "../contracts/host-error.ts"
import type { AuthorizedItem, ResolvedSource, ViewOpen } from "../contracts/view.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { resolveSource } from "../application/records/view-source.ts"
import type { Wired } from "./wiring.ts"

export const viewItems = (wired: Wired, state: AreaState, place: string, by: Subject) => Effect.gen(function* () {
  const items = wired.neighbours.actions.items(state.area, place)
  const layout = yield* wired.choices.read(state.area, by, place)
  const result: AuthorizedItem[] = []
  for (const item of items) {
    const active = state.active.find((entry) => entry.installation.key.plugin === item.plugin)
    const runtime = wired.neighbours.running.observe({ area: state.area, plugin: item.plugin })
    if (active === undefined || runtime === undefined) {continue}
    const { installation, manifest } = active
    const source: ResolvedSource = { area: state.area, plugin: item.plugin, contribution: item.contribution,
      revocation: wired.permissions.grants.revocation(installation.key), installationId: installation.installationId, generationId: installation.generationId, executionId: runtime.executionId }
    const found = yield* resolveSource(wired.viewSources, state, source)
    const { contribution } = found
    const settings = contribution.uses.some(({ id }) => id === "host/settings")
      ? yield* wired.permissions.settings.read(installation.key, by) : undefined
    yield* resolveSource(wired.viewSources, state, source)
    const available = new Set([...wired.capabilities.list().map(({ id }) => id), ...state.active.flatMap(({ manifest: current }) => [
      ...current.opens.operations.map(({ id }) => id), ...current.opens.events.map(({ id }) => id), ...current.state.filter(({ allow }) => allow.includes("read")).map(({ id }) => id),
    ])])
    const run = contribution.fields.run
    const form = typeof run === "string" ? wired.neighbours.actions.describe(state.area, run)?.input ?? wired.capabilities.list().find(({ id }) => id === run)?.input : undefined
    result.push({ ...item, source, version: manifest.version, digest: installation.digest, pluginTitle: manifest.title,
      uses: contribution.uses.filter((use) => use.optional !== true || available.has(use.id)).map(({ id }) => id),
      views: contribution.views ?? [], ...(settings === undefined ? {} : { settings }), ...(contribution.input === undefined ? {} : { input: contribution.input }),
      ...(layout.hidden.includes(item.id) ? { hidden: true as const } : {}), ...(form === undefined ? {} : { form }) })
  }
  const position = new Map(layout.order.map((id, index) => [id, index]))
  return result.map((item, index) => ({ item, index })).toSorted((left, right) =>
    (position.get(left.item.id) ?? Number.MAX_SAFE_INTEGER) - (position.get(right.item.id) ?? Number.MAX_SAFE_INTEGER) || left.index - right.index).map(({ item }) => item)
})

const unavailable = () => new HostError("unavailable", undefined, "unavailable", "later")

/** Resolve the actual installed contribution and its owner's place schema, never a renderer ID. */
export const openView = (wired: Wired, state: AreaState, request: ViewOpen, by: Subject) => Effect.gen(function* () {
  if (!request.current()) {return yield* Effect.fail(unavailable())}
  const owners = state.active.flatMap(({ manifest }) => manifest.opens.places.filter(({ id }) => id === request.place))
  const owner = owners.at(0)
  if (owners.length !== 1 || owner === undefined || !Value.Check(Type.Unsafe(owner.input), request.input)) {return yield* Effect.fail(new HostError("bad-value"))}
  const contributions = state.active.flatMap(({ manifest }) => manifest.contributes.filter(({ id }) => id === request.contribution))
  const contribution = contributions.at(0)
  if (contributions.length !== 1 || contribution?.action !== "add" || contribution.target !== request.place
    || contribution.input !== undefined || (contribution.views?.length ?? 0) === 0
    || !contribution.uses.some(({ id }) => id === request.target)) {return yield* Effect.fail(unavailable())}
  const items = yield* viewItems(wired, state, request.place, by)
  const matches = items.filter((item) => item.contribution === request.contribution && item.views.length > 0 && item.input === undefined)
  if (matches.length !== 1 || !request.current()) {return yield* Effect.fail(unavailable())}
  return matches.at(0)!
})
