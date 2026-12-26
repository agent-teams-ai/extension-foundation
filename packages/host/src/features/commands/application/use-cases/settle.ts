import type { Manifest } from "@extension-foundation/core"
import { Effect, Exit } from "effect"
import { bothFlows, flowsOf } from "../../domain/flows.ts"
import type { Starting } from "../records/cause.ts"
import { selectActive } from "../../domain/select-active.ts"
import type { Because, Selection } from "../../domain/select-active.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Failure } from "../ports/failures.ts"
import type { Installations } from "../ports/records.ts"
import type { Conflict, Neighbours } from "../ports/runtime.ts"
import { stopOne } from "../records/stop-one.ts"
import { readArea } from "./read-area.ts"
import type { Listing } from "./read-area.ts"

export interface Settling<Ports, Relations, Entry> extends Starting {
  readonly installations: Installations
  readonly neighbours: Neighbours<Ports, Relations, Entry>
}
export interface Changed {
  readonly started: readonly string[]
  readonly stopped: readonly string[]
  readonly waiting: readonly { readonly plugin: string; readonly because: Because }[]
  readonly conflicts: readonly Conflict[]
}

const select = (state: AreaState, listing: Listing): Selection =>
  selectActive(
    listing.items.map((item) => ({ plugin: item.key.plugin, version: item.version, enabled: item.enabled })),
    new Map([...listing.manifests].map(([plugin, manifest]) => [plugin, manifest.requires])),
    { broken: listing.broken, failed: new Set(state.failed.keys()) },
  )

// Dependants first: the reverse of the start order.
const stopExtra = <Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
  listing: Listing,
) =>
  Effect.gen(function* () {
    const digests = new Map(listing.items.map((item) => [item.key.plugin, item.digest]))
    const wanted = new Set(select(state, listing).active)
    const extra = [...state.running]
      .filter(([plugin, digest]) => !wanted.has(plugin) || digests.get(plugin) !== digest)
      .map(([plugin]) => plugin)
      .toReversed()
    for (const plugin of extra) {
      yield* stopOne(settling.neighbours.running, state, plugin)
    }
    return extra
  })

// A failed plugin is marked and the selection is made again, so that its dependants wait for it.
const startMissing = <Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
  listing: Listing,
) =>
  Effect.gen(function* () {
    const installed = new Map(listing.items.map((item) => [item.key.plugin, item]))
    const started: string[] = []
    for (let selection = select(state, listing); ; selection = select(state, listing)) {
      const next = selection.active.find((plugin) => !state.running.has(plugin))
      const item = next === undefined ? undefined : installed.get(next)
      const manifest = next === undefined ? undefined : listing.manifests.get(next)
      if (next === undefined || item === undefined || manifest === undefined) {
        state.inactive = selection.inactive
        return started
      }
      const { running, portsOf } = settling.neighbours
      const ports = portsOf(state.area, (id) => state.rename(id))
      const exit = yield* Effect.exit(running.start(item, manifest, ports))
      if (Exit.isSuccess(exit)) {
        state.running.set(next, item.digest)
        started.push(next)
      } else if (Exit.hasInterrupts(exit)) {
        return yield* Effect.interrupt
      } else {
        state.failed.set(next, item.digest)
      }
    }
  })

const forgetFailures = (state: AreaState, listing: Listing): void => {
  for (const [plugin, digest] of state.failed) {
    const item = listing.items.find((entry) => entry.key.plugin === plugin)
    if (item === undefined || !item.enabled || item.digest !== digest) {
      state.failed.delete(plugin)
    }
  }
}

// With current names: what the plan and the decision are made of. A plugin runs with its manifest as written.
const activeOf = (state: AreaState, listing: Listing, current: ReadonlyMap<string, Manifest>) =>
  listing.items.flatMap((installation) => {
    const manifest = current.get(installation.key.plugin)
    return manifest === undefined || !state.running.has(installation.key.plugin) ? [] : [{ installation, manifest }]
  })

// Enabled, but not running: a failed start, a wait for a dependency or an unreadable record.
const idleOf = (state: AreaState, listing: Listing): ReadonlySet<string> =>
  new Set([
    ...listing.items.filter((item) => item.enabled && !state.running.has(item.key.plugin)).map((item) => item.key.plugin),
    ...listing.broken,
  ])

// Nothing is switched off: the calls that miss something are refused when they are made.
const recheck = <Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
) =>
  Effect.gen(function* () {
    const { names, diagnostics } = settling.neighbours
    const manifests = state.active.map((plugin) => plugin.manifest)
    const found = new Map(manifests.map((manifest) =>
      [manifest.id, names.check(manifest, manifests.filter((other) => other !== manifest))]))
    for (const [plugin, problems] of found) {
      if (JSON.stringify(problems) !== JSON.stringify(state.problems.get(plugin) ?? [])) {
        const detail = { plugin, problems: problems.map(({ code, at, need }) => ({ code, at, need })) }
        yield* diagnostics.record(state.area, { code: "need-problems", activity: settling.newActivity(), detail })
      }
    }
    state.problems = new Map([...found].filter(([, problems]) => problems.length > 0))
  })

// The flows come first, and with the old ones until the new plan stands: between two steps no path is open.
const publish = <Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
  plan: { readonly active: AreaState["active"]; readonly choices: AreaState["choices"]; readonly idle: ReadonlySet<string> },
) =>
  Effect.gen(function* () {
    const { access, actions, summary } = settling.neighbours
    const flows = flowsOf(summary.of(plan.active, plan.choices))
    yield* access.setFlows(state.area, bothFlows(state.flows, flows))
    const conflicts = yield* actions.refresh(state.area, plan.active, plan.choices, plan.idle)
    yield* access.setFlows(state.area, flows)
    state.flows = flows
    return conflicts
  })

/** Makes what runs follow what is stored. Doing it twice without changes does nothing. */
export function settle<Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
): Effect.Effect<Changed, Failure> {
  return Effect.gen(function* () {
    const listing = yield* readArea(settling.installations, state.area)
    const choices = yield* settling.installations.choices(state.area)
    const current = settling.neighbours.names.current([...listing.manifests.values()])
    state.rename = current.rename
    forgetFailures(state, listing)
    const stopped = yield* stopExtra(settling, state, listing)
    const started = yield* startMissing(settling, state, listing)
    // `current` answers in the order it was asked.
    const plugins = [...listing.manifests.keys()]
    const renamed = new Map(current.manifests.map((manifest, at) => [plugins.at(at) ?? manifest.id, manifest]))
    const active = activeOf(state, listing, renamed)
    const conflicts = yield* publish(settling, state, { active, choices, idle: idleOf(state, listing) })
    state.active = active
    state.choices = choices
    yield* recheck(settling, state)
    const waiting = [...state.inactive]
      .filter(([plugin]) => listing.items.some((item) => item.key.plugin === plugin && item.enabled))
      .map(([plugin, because]) => ({ plugin, because }))
      .toSorted((left, right) => (left.plugin < right.plugin ? -1 : 1))
    return { started, stopped, waiting, conflicts }
  })
}
