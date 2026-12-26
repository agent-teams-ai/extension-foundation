import { Effect, Exit } from "effect"
import { selectActive } from "../../domain/select-active.ts"
import type { Because, Selection } from "../../domain/select-active.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Failure } from "../ports/failures.ts"
import type { Installations } from "../ports/records.ts"
import type { Conflict, Neighbours } from "../ports/runtime.ts"
import { stopOne } from "../records/stop-one.ts"
import { readArea } from "./read-area.ts"
import type { Listing } from "./read-area.ts"

export interface Settling<Ports, Relations, Entry> {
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
      const exit = yield* Effect.exit(running.start(item, manifest, portsOf(state.area)))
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

const activeOf = (state: AreaState, listing: Listing) =>
  listing.items.flatMap((installation) => {
    const manifest = listing.manifests.get(installation.key.plugin)
    return manifest === undefined || !state.running.has(installation.key.plugin) ? [] : [{ installation, manifest }]
  })

// Enabled, but not running: a failed start, a wait for a dependency or an unreadable record.
const idleOf = (state: AreaState, listing: Listing): ReadonlySet<string> =>
  new Set([
    ...listing.items.filter((item) => item.enabled && !state.running.has(item.key.plugin)).map((item) => item.key.plugin),
    ...listing.broken,
  ])

/** Makes what runs follow what is stored. Doing it twice without changes does nothing. */
export function settle<Ports, Relations, Entry>(
  settling: Settling<Ports, Relations, Entry>,
  state: AreaState,
): Effect.Effect<Changed, Failure> {
  return Effect.gen(function* () {
    const listing = yield* readArea(settling.installations, state.area)
    const choices = yield* settling.installations.choices(state.area)
    forgetFailures(state, listing)
    const stopped = yield* stopExtra(settling, state, listing)
    const started = yield* startMissing(settling, state, listing)
    const active = activeOf(state, listing)
    const conflicts = yield* settling.neighbours.actions.refresh(state.area, active, choices, idleOf(state, listing))
    state.active = active
    state.choices = choices
    const waiting = [...state.inactive]
      .filter(([plugin]) => listing.items.some((item) => item.key.plugin === plugin && item.enabled))
      .map(([plugin, because]) => ({ plugin, because }))
      .toSorted((left, right) => (left.plugin < right.plugin ? -1 : 1))
    return { started, stopped, waiting, conflicts }
  })
}
