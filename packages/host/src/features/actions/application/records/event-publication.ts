import { Deferred, Effect, Exit, Option } from "effect"
import type { Semaphore } from "effect"
import type { Json } from "@extension-foundation/core"
import { parseEventRecord } from "../../domain/event-record.ts"
import type { Participant } from "../../domain/participants.ts"
import type { Cause } from "../ports/running.ts"
import { applyIdle, CASCADE_LIMIT, recordOf, restore, WAITING_LIMIT } from "./events.ts"
import type { Area, Entry, EventEnv, Open, Roots } from "./events.ts"
import { PERSIST_WAIT, retryPersistence } from "./event-persistence.ts"

export type Published = "queued" | "limited" | "unsaved" | "cascade-limit"
export interface PublicationEnv { readonly env: EventEnv; readonly counters: Roots }

export interface Publication {
  readonly area: string
  readonly name: string
  readonly id: string
  readonly data: Json
  readonly observed: boolean
  readonly cause: Cause
}

interface Reservation {
  readonly publication: Publication
  readonly listeners: readonly Participant[]
  readonly key: string
  readonly now: number
  readonly stored: Deferred.Deferred<boolean>
  readonly lock: Semaphore.Semaphore
}

// One synchronous step: the cascade counter, the limit of waiting deliveries and the open record agree.
export const reserve = ({ counters }: PublicationEnv, area: Area, given: Reservation): Open | "limited" | readonly string[] => {
  const { publication, listeners, key, now, stored, lock } = given
  const { name, id, data, observed, cause } = publication
  const root = counters.statistics(area.name, cause.root)
  if (root.total + listeners.length > CASCADE_LIMIT) {
    return [...root.plugins].toSorted()
  }
  const unfinishedWrites = [...area.open.values()].filter((open) => open.unsaved || open.initializing).length
  if (area.waiting + unfinishedWrites + listeners.length > WAITING_LIMIT ||
    (area.reading !== undefined && area.reading.touched.size >= WAITING_LIMIT)) {
    return "limited"
  }
  counters.hold(area.name, cause.root, listeners.length, { appended: listeners.length, plugins: listeners.map(({ plugin }) => plugin) })
  area.waiting += listeners.length
  const waiting = new Map(
    listeners.map((listener): [string, Entry] => [listener.id, { tries: 0, next: now, phase: "queued" }]),
  )
  const { depth, subject } = cause
  const record = { data, observed, cause: { root: cause.root, depth, subject }, outer: cause.activity, at: now }
  const open: Open = {
    key, name, id, stored, waiting, record: { ...record, chain: root.total + listeners.length }, lock,
    revision: "absent", unsaved: false, retrying: false,
    version: 0, retired: 0, initializing: true, conflicted: false,
    release: (count) => { counters.release(area.name, cause.root, count) },
  }
  area.open.set(key, open)
  area.reading?.touched.add(key)
  return open
}

const release = ({ counters }: PublicationEnv, area: Area, open: Open): void => {
  if (area.open.get(open.key) !== open) { return }
  area.open.delete(open.key)
  area.waiting -= open.waiting.size
  counters.hold(area.name, open.record.cause.root, 0, { appended: -open.waiting.size })
  counters.release(area.name, open.record.cause.root, open.waiting.size)
}

// Stored already, by an earlier try whose answer was lost or before this run: its deliveries go on.
const takeStored = (given: PublicationEnv, area: Area, open: Open): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const { env, counters } = given
    const read = yield* Effect.exit(Effect.tryPromise(() => env.storage.read("events", open.key)))
    if (Exit.isFailure(read)) {
      return "unsaved"
    }
    if (area.open.get(open.key) !== open) {
      return "unsaved"
    }
    // Keep the reservation until the read completes. A duplicate emit still joins this owner.
    const found = read.value
    if (found !== undefined && (found.key !== open.key || parseEventRecord(found.value) === undefined)) {
      yield* env.diagnostics.record(area.name, { code: "event-broken", activity: env.newActivity() })
      return "unsaved"
    }
    yield* Effect.sync(() => {
      if (area.open.get(open.key) !== open) {
        return
      }
      release(given, area, open)
      if (found !== undefined) {
        restore(counters, area, found)
      }
    })
    if (found !== undefined) {
      yield* applyIdle(env, counters, area)
      area.wake()
    }
    return found === undefined ? "unsaved" : "queued"
  })

// Only after the save do the deliveries go into the queue.
const store = (given: PublicationEnv, area: Area, open: Open): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const value = recordOf(open)
    const saved = yield* Effect.exit(Effect.tryPromise(() =>
      given.env.storage.save({ kind: "events", key: open.key, value, expected: "absent" })))
    if (area.open.get(open.key) !== open) {
      yield* Deferred.succeed(open.stored, false)
      return "unsaved"
    }
    if (Exit.isSuccess(saved) && saved.value.saved) {
      open.revision = saved.value.revision
      delete open.recover
      // The original save acknowledged before any waiter or delivery can admit more work.
      open.initializing = false
      if (!area.closed && area.open.get(open.key) === open) {
        area.lanes.offer([...open.waiting.keys()].map((contribution) =>
          ({ lane: contribution, value: { key: open.key, contribution } })))
      }
      yield* Deferred.succeed(open.stored, true)
      return "queued"
    }
    // A refusal and a lost acknowledgement both need an authoritative read under this reservation.
    const outcome = yield* takeStored(given, area, open)
    if (outcome === "unsaved" && area.open.get(open.key) === open) {
      open.recover = Effect.suspend(() => open.initializing ? Effect.void :
        Effect.andThen(beginStore(given, area, open), Effect.suspend(() => awaitStored(open))).pipe(Effect.asVoid))
    }
    // After the stored record is open, so that a second `emit` of the id finds it.
    yield* Deferred.succeed(open.stored, outcome === "queued")
    return outcome
  }).pipe(Effect.ensuring(Effect.gen(function* () {
    open.initializing = false
    yield* retryPersistence(given.env, area, open)
  })))

export const awaitStored = (open: Open): Effect.Effect<Published> =>
  Effect.map(Deferred.await(open.stored).pipe(Effect.timeoutOption(PERSIST_WAIT)), (result) =>
    Option.isSome(result) && result.value ? "queued" : "unsaved")

export const beginStore = (given: PublicationEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    if (area.closed) {
      release(given, area, open)
      yield* Deferred.succeed(open.stored, false)
      return
    }
    if (!open.initializing) {
      open.stored = Deferred.makeUnsafe<boolean>()
    }
    open.initializing = true
    yield* Effect.forkIn(store(given, area, open), given.env.scope, { uninterruptible: true })
  }).pipe(Effect.uninterruptible)
