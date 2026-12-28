import type { Json } from "@extension-foundation/core"
import { Clock, Deferred, Effect, Semaphore } from "effect"
import { recordKey } from "../../domain/event-record.ts"
import type { Matches } from "../operation/values.ts"
import type { RootLease } from "../ports/lifetime.ts"
import { awaitStored, beginStore, reserve } from "../records/event-publication.ts"
import type { Publication, Published, PublicationEnv } from "../records/event-publication.ts"
import { closeDeliveries } from "../records/close-deliveries.ts"
import type { EventEnv } from "../records/events.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Cause } from "../ports/running.ts"
import { resumeEvents } from "./resume-events.ts"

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
  readonly keeping: <A, E>(area: string, cause: Cause, work: (lifetime: RootLease) => Effect.Effect<A, E>) => Effect.Effect<A, E | CallFailure>
  /** The plan of the area changed: stored events of the area go on. */
  readonly replanned: (area: string) => Effect.Effect<void>
  readonly close: Effect.Effect<{ readonly complete: boolean; readonly settled: boolean; readonly debts: readonly unknown[] }>
  /** Native owner teardown waits the original delivery scope, without an observation cutoff. */
  readonly finalize: Effect.Effect<void>
}

interface Env extends PublicationEnv {
  readonly runner: ReturnType<typeof resumeEvents>
  readonly closed: () => boolean
}

const publish = (given: Env, publication: Publication): Effect.Effect<Published> =>
  Effect.gen(function* () {
    const { env, runner } = given
    if (given.closed()) {
      return "unsaved"
    }
    const { area: name, cause } = publication
    const listeners = env.sets.get(name)?.plan.observers.get(publication.name) ?? []
    if (listeners.length === 0) {
      return "queued"
    }
    const area = yield* runner.areaOf(name)
    if (area.closed) {
      return "unsaved"
    }
    const key = recordKey(name, publication.name, publication.id)
    const known = area.open.get(key)
    if (known !== undefined) {
      if (!known.initializing && known.revision === "absent") {
        yield* beginStore(given, area, known)
      }
      return yield* awaitStored(known)
    }
    const stored = yield* Deferred.make<boolean>()
    const lock = yield* Semaphore.make(1)
    const now = yield* Clock.currentTimeMillis
    const mayReserve = () => !given.closed() && !area.closed
    if (!mayReserve()) {
      return "unsaved"
    }
    if (area.open.has(key)) {
      return yield* publish(given, publication)
    }
    const reserved = yield* Effect.uninterruptible(Effect.gen(function* () {
      const open = reserve(given, area, { publication, listeners, key, now, stored, lock })
      // A fresh reservation starts its writer in the same short ownership transition.
      if (typeof open !== "string" && "key" in open) { yield* beginStore(given, area, open) }
      return open
    }))
    if (reserved === "limited") {
      return reserved
    }
    if ("key" in reserved) {
      return yield* awaitStored(reserved)
    }
    yield* env.diagnostics.record(name, { code: "cascade-limit", activity: cause.activity, detail: { plugins: reserved } })
    return "cascade-limit"
  })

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
        yield* given.env.diagnostics.record(area, { code, activity: cause.activity })
      }
    })

export function makeDeliveries(env: EventEnv): Deliveries {
  const counters = env.rootLifetime
  const runner = resumeEvents(env, counters)
  let closed = false
  const given = { env, counters, runner, closed: () => closed }
  const keeping: Deliveries["keeping"] = (area, cause, work) =>
    Effect.acquireUseRelease(
      env.rootLifetime.open(area, cause.root).pipe(Effect.mapError(() => env.failures.call("failed", "later", { reason: "storage" }))),
      work,
      (lifetime) => Effect.sync(lifetime.release),
    )
  const close = Effect.suspend(() => {
    closed = true
    return closeDeliveries(env, runner.areas()).pipe(
      Effect.tap(() => env.rootLifetime.awaitRetirements),
      Effect.map((report) => {
        const roots = env.rootLifetime.snapshot()
        return { complete: report.complete && roots.complete, settled: report.settled && roots.settled,
          debts: Object.freeze([...report.debts, ...roots.debts]) }
      }),
    )
  })
  const emit: Deliveries["emit"] = (area, event, cause) => Effect.gen(function* () {
    yield* runner.resume(area)
    if (!(yield* runner.areaOf(area)).loaded) {return yield* env.failures.call("failed", "later", { reason: "storage" })}
    // Replacing an initial reservation with its stored copy must keep the same admitted lifetime.
    return yield* keeping(area, cause, () => emitWith(given)(area, event, cause))
  })
  const finalize = close.pipe(Effect.ensuring(Effect.promise(env.stop)), Effect.asVoid)
  return { emit, observed: observedWith(given), keeping, replanned: runner.resume, close, finalize }
}
