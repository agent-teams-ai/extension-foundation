import { Effect } from "effect"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { HostError } from "../contracts/host-error.ts"
import type { Json } from "@extension-foundation/core"
import type { AuthorizedItem, NestedItem, ResolvedSource, ViewOpen } from "../contracts/view.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { withheldOf } from "../application/records/missing.ts"
import { resolveSource } from "../application/records/view-source.ts"
import type { Wired } from "./wiring.ts"

export const viewItems = (wired: Wired, state: AreaState, place: string, by: Subject) => Effect.gen(function* () {
  const items = wired.neighbours.actions.items(state.area, place)
  const layout = yield* wired.choices.read(state.area, by, place)
  const contracts = new Map(wired.capabilities.list().map(({ id, contract }) => [id, contract]))
  const result: AuthorizedItem[] = []
  for (const item of items) {
    const active = state.active.find((entry) => entry.installation.key.plugin === item.plugin)
    const runtime = wired.neighbours.running.observe({ area: state.area, plugin: item.plugin })
    if (active === undefined || runtime === undefined) {continue}
    const { installation, manifest } = active
    const matched = manifest.contributes.find((entry) => entry.id === item.contribution)
    if (matched === undefined || withheldOf(manifest, matched, contracts).length > 0) {continue}
    const source: ResolvedSource = { area: state.area, plugin: item.plugin, contribution: item.contribution,
      revocation: wired.permissions.grants.revocation(installation.key), installationId: installation.installationId, generationId: installation.generationId, executionId: runtime.executionId }
    const found = yield* resolveSource(wired.viewSources, state, source)
    const { contribution } = found
    const settings = contribution.uses.some(({ id }) => id === "host/settings")
      ? yield* wired.permissions.settings.read(installation.key, by) : undefined
    yield* resolveSource(wired.viewSources, state, source)
    const available = new Set([...wired.capabilities.list().flatMap(({ id, contract }) => {
      const need = manifest.needs.find((entry) => entry.id === id)
      return need === undefined || need.contract === contract ? [id] : []
    }), ...state.active.flatMap(({ manifest: current }) => [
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
  const offered = state.active.flatMap(({ manifest }) => manifest.contributes
    .filter(({ id }) => id === request.contribution).map((contribution) => ({ manifest, contribution })))
  const found = offered.at(0)
  const contribution = found?.contribution
  if (offered.length !== 1 || found === undefined || contribution === undefined || contribution.action !== "add"
    || contribution.target !== request.place || contribution.input !== undefined || (contribution.views?.length ?? 0) === 0
    || !contribution.uses.some(({ id }) => id === request.target)) {return yield* Effect.fail(unavailable())}
  const contracts = new Map(wired.capabilities.list().map(({ id, contract }) => [id, contract]))
  if (withheldOf(found.manifest, contribution, contracts).length > 0) {return yield* Effect.fail(unavailable())}
  const items = yield* viewItems(wired, state, request.place, by)
  const matches = items.filter((item) => item.contribution === request.contribution && item.views.length > 0 && item.input === undefined)
  if (matches.length !== 1 || !request.current()) {return yield* Effect.fail(unavailable())}
  return matches.at(0)!
})

/** A child point must be declared by this exact live parent generation. */
export const nestedItems = (wired: Wired, state: AreaState, parent: ResolvedSource, place: string, input: Json, by: Subject) => Effect.gen(function* () {
  // Parent lifetime is distinct from any one target grant; this refresh is used only to resolve its generation.
  const resolveParent = () => resolveSource(wired.viewSources, state, { ...parent, revocation: wired.viewSources.revocation({ area: parent.area, plugin: parent.plugin }) })
  yield* resolveParent()
  const active = state.active.find((entry) => entry.installation.key.plugin === parent.plugin && entry.installation.installationId === parent.installationId && entry.installation.generationId === parent.generationId)
  const points = active?.manifest.opens.places.filter((candidate) => candidate.id === place) ?? []
  const point = points.at(0)
  if (points.length !== 1 || point === undefined || point.kind !== "panel") {return yield* Effect.fail(unavailable())}
  if (!Value.Check(Type.Unsafe(point.input), input)) {return yield* Effect.fail(new HostError("bad-value"))}
  const items = yield* viewItems(wired, state, place, by)
  const result: NestedItem[] = []
  for (const item of items) {
    if (item.views.length === 0) {continue}
    const child = yield* resolveSource(wired.viewSources, state, item.source)
    if (child.contribution.action !== "add" || child.contribution.target !== place) {continue}
    let mapped = input
    if (item.input !== undefined) {
      if (input === null || typeof input !== "object" || Array.isArray(input)) {return yield* Effect.fail(unavailable())}
      const values = input as { readonly [key: string]: Json }
      const copy: { [name: string]: Json } = {}
      for (const [field, from] of Object.entries(item.input)) {
        if (Object.hasOwn(values, from)) {Object.defineProperty(copy, field, { value: values[from], enumerable: true })}
      }
      mapped = Object.freeze(copy)
    }
    const source = item.source
    const current = () => {
      const active = state.active.find((entry) => entry.installation.key.plugin === source.plugin)
      return child.runtime.current() && active !== undefined && active.installation.installationId === source.installationId && active.installation.generationId === source.generationId
    }
    result.push({ item, input: mapped, sourceCurrent: current })
  }
  yield* resolveParent()
  const parentCurrent = () => {
    const active = state.active.find((entry) => entry.installation.key.plugin === parent.plugin)
    const runtime = wired.neighbours.running.observe({ area: parent.area, plugin: parent.plugin })
    return active !== undefined && active.installation.installationId === parent.installationId && active.installation.generationId === parent.generationId
      && runtime !== undefined && runtime.executionId === parent.executionId && runtime.current()
  }
  if (!parentCurrent() || result.some((item) => !item.sourceCurrent())) {return yield* Effect.fail(unavailable())}
  return { items: result, parentCurrent }
})
