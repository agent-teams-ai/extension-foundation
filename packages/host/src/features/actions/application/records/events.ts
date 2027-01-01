import { Clock, Deferred, Effect, Semaphore } from "effect"
import type { Fiber, Scope } from "effect"
import { isHeld, keyParts, parseEventRecord } from "../../domain/event-record.ts"
import type { EventRecord } from "../../domain/event-record.ts"
import type { Neighbours } from "../operation/context.ts"
import type { Matches } from "../operation/values.ts"
import type { History } from "../ports/history.ts"
import type { Storage, StoredRecord } from "../ports/storage.ts"
import type { Sets } from "../use-cases/refresh-actions.ts"
import type { RootLifetime } from "../ports/lifetime.ts"
import { keep } from "./event-persistence.ts"
export { keep } from "./event-persistence.ts"

export const WAITING_LIMIT = 1_000
export const CASCADE_LIMIT = 1_000
export const WORKERS = 4
const HELD_MILLIS = 30 * 24 * 60 * 60 * 1_000

/** One delivery of a stored event, by the key of its record. */
export interface Delivery {
  readonly key: string
  readonly contribution: string
}

export interface Lanes {
  readonly offer: (deliveries: readonly { readonly lane: string; readonly value: Delivery }[]) => void
}

export interface EventEnv extends Neighbours {
  readonly now: () => number
  readonly rootLifetime: RootLifetime
  readonly sets: Sets
  readonly applicationEvents: ReadonlyMap<string, Matches>
  readonly newActivity: () => string
  readonly lanes: (run: (delivery: Delivery) => Effect.Effect<void>) => Effect.Effect<Lanes>
  readonly storage: Storage
  readonly history: History
  /** Where the sleepers and the saving again live. */
  readonly scope: Scope.Scope
  readonly stop: () => Promise<void>
}

/** `sleeping` waits for its time; `parked`, for the next plan and not counted as waiting: held or stopped. */
export interface Entry {
  tries: number
  next: number
  phase: "sleeping" | "queued" | "running" | "parked"
}

export interface Open {
  readonly key: string
  readonly name: string
  readonly id: string
  readonly record: Omit<EventRecord, "waiting">
  readonly waiting: Map<string, Entry>
  /** Changes of one record are saved one after another. */
  readonly lock: Semaphore.Semaphore
  /** Done with `false` when the first save of the event failed. */
  stored: Deferred.Deferred<boolean>
  revision: number | "absent"
  unsaved: boolean
  retrying: boolean
  version: number
  retired: number
  readonly release: (count: number) => void
  saving?: Fiber.Fiber<void>
  initializing: boolean
  conflicted: boolean
  /** Initial persistence recovery uses the same per-record retry owner as acknowledgements. */
  recover?: Effect.Effect<void>
}

export interface Area {
  readonly name: string
  readonly open: Map<string, Open>
  readonly lanes: Lanes
  /** Deliveries of the area that are stored or reserved, and neither running nor parked. */
  waiting: number
  loaded: boolean
  /** A fiber tries to load again. */
  loading: boolean
  closed: boolean
  reading?: { readonly promise: Promise<readonly StoredRecord[]>; readonly touched: Set<string>; pending: boolean }
  wake: () => void
}

export type Roots = RootLifetime

export const recordOf = ({ record, waiting }: Open): EventRecord => ({
  ...record,
  waiting: Object.fromEntries([...waiting].map(([id, { tries, next }]) => [id, { tries, next }])),
})

/** Parks what an idle plugin holds back, lets the rest go on, and drops what was held for too long. */
export const applyIdle = (env: EventEnv, _counters: Roots, area: Area): Effect.Effect<void> =>
  Effect.gen(function* () {
    if (area.closed) {
      return
    }
    const idle = env.sets.get(area.name)?.idle ?? new Set<string>()
    const now = yield* Clock.currentTimeMillis
    for (const open of area.open.values()) {
      if (open.conflicted) { continue }
      let dropped = false
      for (const [contribution, entry] of open.waiting) {
        if (entry.phase !== "sleeping" && entry.phase !== "parked") {
          continue
        }
        const held = isHeld(idle, open.name, contribution)
        if (entry.phase === (held ? "sleeping" : "parked")) {
          area.waiting += held ? -1 : 1
          entry.phase = held ? "parked" : "sleeping"
        }
        if (held && now - open.record.at > HELD_MILLIS) {
          open.waiting.delete(contribution)
          open.retired += 1
          const activity = env.newActivity()
          yield* env.diagnostics.record(area.name, { code: "event-dropped", contribution, activity })
          dropped = true
        }
      }
      if (dropped) {
        yield* keep(env, area, open)
      }
    }
  })

// One synchronous step: a record that is open already, also one reserved by an `emit`, is not replaced.
export const restore = (counters: Roots, area: Area, found: StoredRecord): boolean => {
  const parts = keyParts(found.key)
  const parsed = parseEventRecord(found.value)
  if (parts === undefined || parsed === undefined) {
    return false
  }
  if (area.open.has(found.key)) {
    return true
  }
  const { waiting, ...record } = parsed
  const stored = Deferred.makeUnsafe<boolean>()
  Deferred.doneUnsafe(stored, Effect.succeed(true))
  const entries = Object.entries(waiting).map(
    ([id, { tries, next }]): [string, Entry] => [id, { tries, next, phase: "parked" }],
  )
  const [, name, id] = parts
  counters.hold(area.name, record.cause.root, entries.length, { restored: record.chain })
  area.open.set(found.key, {
    key: found.key, name, id, record, stored, waiting: new Map(entries), lock: Semaphore.makeUnsafe(1),
    revision: found.revision, unsaved: false, retrying: false,
    version: 0, retired: 0, initializing: false, conflicted: false,
    release: (count) => { counters.release(area.name, record.cause.root, count) },
  })
  return true
}

/** Takes a stored record into work, parked until `applyIdle`; a corrupt one is reported and stays. */
export const takeIn = (env: EventEnv, counters: Roots, area: Area, found: StoredRecord): Effect.Effect<void> =>
  Effect.suspend(() =>
    restore(counters, area, found)
      ? Effect.void
      : env.diagnostics.record(area.name, { code: "event-broken", activity: env.newActivity() }),
  )
