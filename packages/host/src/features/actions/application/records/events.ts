import { Clock, Deferred, Effect, Semaphore } from "effect"
import type { Scope } from "effect"
import { LONGEST_DELAY, retryDelay } from "../../domain/retry-times.ts"
import { isHeld, keyParts, parseEventRecord } from "../../domain/event-record.ts"
import type { EventRecord } from "../../domain/event-record.ts"
import type { Neighbours } from "../operation/context.ts"
import type { Matches } from "../operation/values.ts"
import type { History } from "../ports/history.ts"
import type { Storage, StoredRecord } from "../ports/storage.ts"
import type { Sets } from "../use-cases/refresh-actions.ts"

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
  readonly sets: Sets
  readonly applicationEvents: ReadonlyMap<string, Matches>
  readonly newActivity: () => string
  readonly lanes: (run: (delivery: Delivery) => Effect.Effect<void>) => Effect.Effect<Lanes>
  readonly storage: Storage
  readonly history: History
  /** Where the sleepers and the saving again live. */
  readonly scope: Scope.Scope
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
  readonly stored: Deferred.Deferred<boolean>
  revision: number | "absent"
  unsaved: boolean
  retrying: boolean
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
  wake: () => void
}

export interface Root {
  total: number
  pending: number
  readonly plugins: Set<string>
}

const rootKey = (area: string, root: string): string => `${area}\n${root}`

/** The cascade counters: kept while anything of their root waits or runs. */
export const roots = () => {
  const open = new Map<string, Root>()
  const get = (area: string, root: string): Root =>
    open.get(rootKey(area, root)) ?? { total: 0, pending: 0, plugins: new Set<string>() }
  const hold = (area: string, root: string, found: Root, count: number): void => {
    found.pending += count
    open.set(rootKey(area, root), found)
  }
  const release = (area: string, root: string, count: number): void => {
    const found = open.get(rootKey(area, root))
    if (found !== undefined) {
      found.pending -= count
      if (found.pending <= 0) {
        open.delete(rootKey(area, root))
      }
    }
  }
  return { get, hold, release }
}

export type Roots = ReturnType<typeof roots>

export const recordOf = ({ record, waiting }: Open): EventRecord => ({
  ...record,
  waiting: Object.fromEntries([...waiting].map(([id, { tries, next }]) => [id, { tries, next }])),
})

/** `saved` holds the deliveries of the moment the write began; `removed`: nothing is left of the event. */
type Written = "saved" | "removed" | "failed"

const write = async (storage: Storage, open: Open): Promise<Written> => {
  // Read once: a delivery may end while the storage works, and its own save follows.
  const empty = open.waiting.size === 0
  if (empty) {
    if (open.revision === "absent" || (await storage.remove("events", open.key, open.revision))) {
      return "removed"
    }
  } else {
    const saved = await storage.save({ kind: "events", key: open.key, value: recordOf(open), expected: open.revision })
    if (saved.saved) {
      open.revision = saved.revision
      return "saved"
    }
  }
  // An earlier write may have arrived although its answer was lost: the next try has the true revision.
  const current = await storage.read("events", open.key)
  open.revision = current?.revision ?? "absent"
  return current === undefined && empty ? "removed" : "failed"
}

const persist = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.uninterruptible(
    open.lock.withPermit(
      Effect.suspend(() => {
        if (area.open.get(open.key) !== open) {
          return Effect.void
        }
        return Effect.tryPromise(() => write(env.storage, open)).pipe(
          Effect.orElseSucceed((): Written => "failed"),
          Effect.map((written) => {
            open.unsaved = written === "failed"
            if (written === "removed") {
              area.open.delete(open.key)
            }
            return written
          }),
        )
      }),
    ),
  )

// The plugin does not run again for this: only the save is repeated.
const saveAgain = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    for (let tries = 1; open.unsaved; tries += 1) {
      yield* Effect.sleep(retryDelay(tries) ?? LONGEST_DELAY)
      yield* persist(env, area, open)
    }
    open.retrying = false
  })

/** Saves a changed record, and again later for as long as the storage fails. */
export const keep = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    yield* persist(env, area, open)
    if (open.unsaved && !open.retrying) {
      open.retrying = true
      yield* Effect.forkIn(saveAgain(env, area, open), env.scope)
    }
  })

/** Parks what an idle plugin holds back, lets the rest go on, and drops what was held for too long. */
export const applyIdle = (env: EventEnv, counters: Roots, area: Area): Effect.Effect<void> =>
  Effect.gen(function* () {
    const idle = env.sets.get(area.name)?.idle ?? new Set<string>()
    const now = yield* Clock.currentTimeMillis
    for (const open of area.open.values()) {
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
          counters.release(area.name, open.record.cause.root, 1)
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
const restore = (counters: Roots, area: Area, found: StoredRecord): boolean => {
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
  const root = counters.get(area.name, record.cause.root)
  root.total = Math.max(root.total, record.chain)
  counters.hold(area.name, record.cause.root, root, entries.length)
  area.open.set(found.key, {
    key: found.key, name, id, record, stored, waiting: new Map(entries), lock: Semaphore.makeUnsafe(1),
    revision: found.revision, unsaved: false, retrying: false,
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
