import { Effect } from "effect"
import type { Deferred, Scope, Semaphore } from "effect"
import { LONGEST_DELAY, retryDelay } from "../../domain/retry-times.ts"
import type { EventRecord } from "../../domain/event-record.ts"
import type { Neighbours } from "../operation/context.ts"
import type { Matches } from "../operation/values.ts"
import type { History } from "../ports/history.ts"
import type { Storage } from "../ports/storage.ts"
import type { Sets } from "../use-cases/refresh-actions.ts"

export const WAITING_LIMIT = 1_000
export const CASCADE_LIMIT = 1_000
export const WORKERS = 4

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

/** `sleeping` waits for its time, `parked` for the next plan: its plugin is stopped. */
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
  /** Deliveries of the area that are stored or reserved and not running. */
  waiting: number
  loaded: boolean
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
