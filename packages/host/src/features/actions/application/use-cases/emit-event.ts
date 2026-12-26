import type { Json } from "@extension-foundation/core"
import { Clock, Deferred, Effect, Exit, Semaphore } from "effect"
import { recordKey } from "../../domain/event-record.ts"
import type { Participant } from "../../domain/participants.ts"
import { activityOf, report } from "../operation/context.ts"
import type { Matches } from "../operation/values.ts"
import { applyIdle, CASCADE_LIMIT, recordOf, roots, takeIn, WAITING_LIMIT } from "../records/events.ts"
import type { Area, Entry, EventEnv, Open, Roots } from "../records/events.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Cause } from "../ports/running.ts"
import { resumeEvents } from "./resume-events.ts"

interface Publication {
  readonly area: string
  readonly name: string
  readonly id: string
  readonly data: Json
  readonly observed: boolean
  readonly cause: Cause
}

export interface Deliveries {
  readonly emit: (
    area: string,
    event: { readonly name: string; readonly id: string; readonly data: Json },
    cause: Cause,
  ) => Effect.Effect<void, CallFailure>
  /** The observers of a finished operation: what cannot be stored or queued is a diagnostic, not an error. */
  readonly observed: (publication: {
    readonly area: string
    readonly target: string
    readonly payload: { readonly input: Json; readonly output: Json }
    readonly cause: Cause
  }) => Effect.Effect<void>
  /** Keeps the cascade counter of the root of `cause` while the work runs. */
  readonly keeping: <A, E>(area: string, cause: Cause, work: Effect.Effect<A, E>) => Effect.Effect<A, E>
  /** The plan of the area changed: stored events of the area go on. */
  readonly replanned: (area: string) => Effect.Effect<void>
}

type Published = "queued" | "limited" | "unsaved" | "cascade-limit"

interface Env {
  readonly env: EventEnv
  readonly counters: Roots
  readonly runner: ReturnType<typeof resumeEvents>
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
const reserve = ({ counters }: Env, area: Area, given: Reservation): Open | "limited" | readonly string[] => {
  const { publication, listeners, key, now, stored, lock } = given
  const { name, id, data, observed, cause } = publication
  const root = counters.get(area.name, cause.root)
  if (root.total + listeners.length > CASCADE_LIMIT) {
    return [...root.plugins].toSorted()
  }
  if (area.waiting + listeners.length > WAITING_LIMIT) {
    return "limited"
  }
  root.total += listeners.length
  counters.hold(area.name, cause.root, root, listeners.length)
  area.waiting += listeners.length
  for (const { plugin } of listeners) {
    root.plugins.add(plugin)
  }
  const waiting = new Map(
    listeners.map((listener): [string, Entry] => [listener.id, { tries: 0, next: now, phase: "queued" }]),
  )
  const { depth, subject } = cause
  const record = { data, observed, cause: { root: cause.root, depth, subject }, outer: cause.activity, at: now }
  const open: Open = {
    key, name, id, stored, waiting, record: { ...record, chain: root.total }, lock,
    revision: "absent", unsaved: false, retrying: false,
  }
  area.open.set(key, open)
  return open
}

const release = ({ counters }: Env, area: Area, open: Open): void => {
  area.open.delete(open.key)
  area.waiting -= open.waiting.size
  const root = counters.get(area.name, open.record.cause.root)
  root.total -= open.waiting.size
  counters.release(area.name, open.record.cause.root, open.waiting.size)
}

// Stored already, by an earlier try whose answer was lost or before this run: its deliveries go on.
const takeStored = ({ env, counters }: Env, area: Area, key: string): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const read = yield* Effect.exit(Effect.tryPromise(() => env.storage.read("events", key)))
    if (Exit.isFailure(read)) {
      return "unsaved"
    }
    if (read.value !== undefined) {
      yield* takeIn(env, counters, area, read.value)
      yield* applyIdle(env, counters, area)
      area.wake()
    }
    return "queued"
  })

// Only after the save do the deliveries go into the queue.
const store = (given: Env, area: Area, open: Open): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const value = recordOf(open)
    const saved = yield* Effect.exit(Effect.tryPromise(() =>
      given.env.storage.save({ kind: "events", key: open.key, value, expected: "absent" })))
    if (Exit.isSuccess(saved) && saved.value.saved) {
      open.revision = saved.value.revision
      area.lanes.offer([...open.waiting.keys()].map((contribution) =>
        ({ lane: contribution, value: { key: open.key, contribution } })))
      yield* Deferred.succeed(open.stored, true)
      return "queued"
    }
    release(given, area, open)
    // Refused because it exists: the event is known already.
    const outcome: Published = Exit.isSuccess(saved) ? yield* takeStored(given, area, open.key) : "unsaved"
    // After the stored record is open, so that a second `emit` of the id finds it.
    yield* Deferred.succeed(open.stored, false)
    return outcome
  })

const publish = (given: Env, publication: Publication): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const { env, runner } = given
    const { area: name, cause } = publication
    const listeners = env.sets.get(name)?.plan.observers.get(publication.name) ?? []
    if (listeners.length === 0) {
      return "queued"
    }
    const area = yield* runner.areaOf(name)
    const key = recordKey(name, publication.name, publication.id)
    const known = area.open.get(key)
    if (known !== undefined) {
      return (yield* Deferred.await(known.stored)) ? "queued" : yield* publish(given, publication)
    }
    const stored = yield* Deferred.make<boolean>()
    const lock = yield* Semaphore.make(1)
    const now = yield* Clock.currentTimeMillis
    if (area.open.has(key)) {
      return yield* publish(given, publication)
    }
    const reserved = reserve(given, area, { publication, listeners, key, now, stored, lock })
    if (reserved === "limited") {
      return reserved
    }
    if ("key" in reserved) {
      return yield* store(given, area, reserved)
    }
    yield* report(activityOf(env, name, cause), "cascade-limit", { detail: { plugins: reserved } })
    return "cascade-limit"
  }).pipe(Effect.uninterruptible)

const emitWith = (given: Env): Deliveries["emit"] =>
  (area, event, cause) =>
    Effect.gen(function* () {
      const { env } = given
      const matches: Matches | undefined =
        env.applicationEvents.get(event.name) ?? env.sets.get(area)?.events.get(event.name)
      if (matches === undefined) {
        return yield* env.failures.call("unavailable", "later")
      }
      // The id is a part of the record key of the event.
      if (!matches(event.data) || event.id === "" || !event.id.isWellFormed()) {
        return yield* env.failures.call("failed", "never", { reason: "invalid-input" })
      }
      const { name, id } = event
      const data = structuredClone(event.data)
      const outcome = yield* publish(given, { area, name, id, data, observed: false, cause })
      if (outcome === "unsaved") {
        return yield* env.failures.call("failed", "later")
      }
      if (outcome !== "queued") {
        return yield* env.failures.call(outcome, outcome === "limited" ? "later" : "never")
      }
    })

const observedWith = (given: Env): Deliveries["observed"] =>
  ({ area, target, payload, cause }) =>
    Effect.gen(function* () {
      const data = structuredClone(payload)
      // Nested calls share the activity of their cause, so each observation gets an id of its own.
      const publication = { area, name: target, id: given.env.newActivity(), data, observed: true, cause }
      const outcome = yield* publish(given, publication)
      if (outcome === "limited" || outcome === "unsaved") {
        const code = outcome === "limited" ? "deliveries-limited" : "deliveries-lost"
        yield* report(activityOf(given.env, area, cause), code)
      }
    })

export function makeDeliveries(env: EventEnv): Deliveries {
  const counters = roots()
  const runner = resumeEvents(env, counters)
  const given = { env, counters, runner }
  const keeping: Deliveries["keeping"] = (area, cause, work) =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        counters.hold(area, cause.root, counters.get(area, cause.root), 1)
      }),
      () => work,
      () =>
        Effect.sync(() => {
          counters.release(area, cause.root, 1)
        }),
    )
  return { emit: emitWith(given), observed: observedWith(given), keeping, replanned: runner.resume }
}
