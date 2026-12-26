import type { Json } from "@extension-foundation/core"
import { Cause as Failure, Clock, Effect } from "effect"
import type { Participant } from "../../domain/participants.ts"
import { activityOf, invoke, permitted, report } from "../operation/context.ts"
import type { Neighbours } from "../operation/context.ts"
import type { Matches } from "../operation/values.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Cause } from "../ports/running.ts"
import type { Sets } from "./refresh-actions.ts"

const WAITING_LIMIT = 1_000
const WORKERS = 4
const CASCADE_LIMIT = 1_000
const DELIVERY_MILLIS = 5 * 60 * 1_000

export interface Delivery {
  readonly participant: Participant
  readonly payload: Json
  /** What access reads the object from: the input of the observed operation, or the event. */
  readonly asked: Json
  readonly cause: Cause
}

export interface Lanes {
  readonly offer: (deliveries: readonly { readonly lane: string; readonly value: Delivery }[]) => boolean
  readonly waiting: () => number
}

export interface DeliveryState extends Neighbours {
  readonly sets: Sets
  readonly applicationEvents: ReadonlyMap<string, Matches>
  readonly newActivity: () => string
  readonly lanes: (area: string, run: (delivery: Delivery) => Effect.Effect<void>) => Effect.Effect<Lanes>
}

export interface Publication {
  readonly area: string
  readonly target: string
  readonly payload: Json
  readonly asked: Json
  readonly cause: Cause
}

export interface Deliveries {
  readonly emit: (
    area: string,
    event: { readonly name: string; readonly id: string; readonly data: Json },
    cause: Cause,
  ) => Effect.Effect<void, CallFailure>
  /** The observers of a finished operation: a full queue is a diagnostic, not an error. */
  readonly observed: (publication: Publication) => Effect.Effect<void>
  /** Keeps the cascade counter of the root of `cause` while the work runs. */
  readonly keeping: <A, E>(area: string, cause: Cause, work: Effect.Effect<A, E>) => Effect.Effect<A, E>
  /** The plan of the area changed: what was skipped before it was not lost by closing. */
  readonly replanned: (area: string) => void
  /** Deliveries that will not run when the Host closes now: queued, or skipped for a plugin it has stopped. */
  readonly dropped: () => number
}

interface Root {
  total: number
  pending: number
  readonly plugins: Set<string>
}

// `stoppedInPlan`: the plugin is stopped and the plan still counts on it, as when the Host closes.
const deliver = (state: DeliveryState, area: string, delivery: Delivery, stoppedInPlan: () => void): Effect.Effect<void> =>
  Effect.gen(function* () {
    const { participant, payload, asked, cause } = delivery
    const key = { area, plugin: participant.plugin }
    const status = state.running.status(key)
    const current = state.sets.get(area)?.plan.observers.get(participant.target)
    if (status === "failed" || current?.every(({ id }) => id !== participant.id) !== false) {
      return
    }
    if (status === "stopped" || status === "stopping") {
      stoppedInPlan()
      return
    }
    const activity = activityOf(state, area, cause)
    if (!(yield* permitted(activity, participant, asked)).allowed) {
      return yield* report(activity, "participant-denied", { contribution: participant.id })
    }
    const now = yield* Clock.currentTimeMillis
    const invocation = { input: structuredClone(payload) }
    yield* invoke(activity, participant, invocation).pipe(
      Effect.timeout(Math.max(0, cause.deadline - now)),
      Effect.catchCause((failure) =>
        Failure.hasInterruptsOnly(failure)
          ? Effect.interrupt
          : report(activity, "observer-failed", { contribution: participant.id }),
      ),
    )
  })

const rootKey = (area: string, { root }: Cause): string => `${area}\n${root}`

const emptyRoot = (): Root => ({ total: 0, pending: 0, plugins: new Set<string>() })

const roots = () => {
  const open = new Map<string, Root>()
  const hold = (key: string) => {
    const root = open.get(key) ?? emptyRoot()
    root.pending += 1
    open.set(key, root)
  }
  const release = (key: string) => {
    const root = open.get(key)
    if (root !== undefined && --root.pending === 0) {
      open.delete(key)
    }
  }
  return { open, hold, release }
}

const childOf = (state: DeliveryState, cause: Cause, now: number): Cause => ({
  activity: state.newActivity(),
  root: cause.root,
  depth: cause.depth + 1,
  deadline: now + DELIVERY_MILLIS,
  subject: cause.subject,
})

interface Offer {
  readonly chains: ReturnType<typeof roots>
  readonly publication: Publication
  readonly now: number
}

// One synchronous step: the cascade counter, the queue and its limit agree.
const offer = (state: DeliveryState, queue: Lanes, { chains, publication, now }: Offer) => {
  const { area, target, payload, asked, cause } = publication
  const listeners = state.sets.get(area)?.plan.observers.get(target) ?? []
  if (listeners.length === 0) {
    return "queued"
  }
  const key = rootKey(area, cause)
  const root = chains.open.get(key) ?? emptyRoot()
  if (root.total + listeners.length > CASCADE_LIMIT) {
    return { plugins: [...root.plugins].toSorted() }
  }
  const deliveries = listeners.map((participant) => ({
    lane: participant.id,
    value: { participant, payload, asked, cause: childOf(state, cause, now) },
  }))
  if (!queue.offer(deliveries)) {
    return "limited"
  }
  root.total += deliveries.length
  root.pending += deliveries.length
  for (const { plugin } of listeners) {
    root.plugins.add(plugin)
  }
  chains.open.set(key, root)
  return "queued"
}

const sum = (counts: Iterable<number>): number => [...counts].reduce((total, count) => total + count, 0)

// One queue per area, made at its first delivery.
const queuesOf = (state: DeliveryState, chains: ReturnType<typeof roots>) => {
  const queues = new Map<string, Lanes>()
  const skipped = new Map<string, number>()
  const skip = (area: string) => () => void skipped.set(area, (skipped.get(area) ?? 0) + 1)
  const replanned = (area: string): void => void skipped.delete(area)
  const dropped = () => sum(skipped.values()) + sum([...queues.values()].map((queue) => queue.waiting()))
  const of = (area: string) =>
    Effect.suspend(() => {
      const known = queues.get(area)
      if (known !== undefined) {
        return Effect.succeed(known)
      }
      const run = (delivery: Delivery) =>
        Effect.ensuring(
          deliver(state, area, delivery, skip(area)),
          Effect.sync(() => {
            chains.release(rootKey(area, delivery.cause))
          }),
        )
      return Effect.map(state.lanes(area, run), (made) => {
        const first = queues.get(area) ?? made
        queues.set(area, first)
        return first
      })
    })
  return { of, replanned, dropped }
}

export function makeDeliveries(state: DeliveryState): Deliveries {
  const chains = roots()
  const queues = queuesOf(state, chains)
  const publish = (publication: Publication) =>
    Effect.gen(function* () {
      const queue = yield* queues.of(publication.area)
      const now = yield* Clock.currentTimeMillis
      const outcome = offer(state, queue, { chains, publication, now })
      if (typeof outcome === "object") {
        const activity = activityOf(state, publication.area, publication.cause)
        yield* report(activity, "cascade-limit", { detail: outcome })
        return "cascade-limit"
      }
      return outcome
    })

  const keeping: Deliveries["keeping"] = (area, cause, work) => {
    const key = rootKey(area, cause)
    const held = Effect.sync(() => {
      chains.hold(key)
    })
    return Effect.acquireUseRelease(
      held,
      () => work,
      () =>
        Effect.sync(() => {
          chains.release(key)
        }),
    )
  }

  const { replanned, dropped } = queues
  return { emit: emitWith(state, publish), observed: observedWith(state, publish), keeping, replanned, dropped }
}

type Publish = (publication: Publication) => Effect.Effect<"queued" | "limited" | "cascade-limit">

const emitWith = (state: DeliveryState, publish: Publish): Deliveries["emit"] =>
  (area, event, cause) =>
    Effect.gen(function* () {
      const set = state.sets.get(area)
      const matches: Matches | undefined = state.applicationEvents.get(event.name) ?? set?.events.get(event.name)
      if (matches === undefined) {
        return yield* state.failures.call("unavailable", "later")
      }
      if (!matches(event.data)) {
        return yield* state.failures.call("failed", "never", { reason: "invalid-input" })
      }
      const payload = { id: event.id, data: structuredClone(event.data) }
      const outcome = yield* publish({ area, target: event.name, payload, asked: payload, cause })
      if (outcome !== "queued") {
        return yield* state.failures.call(outcome, outcome === "limited" ? "later" : "never")
      }
    })

const observedWith = (state: DeliveryState, publish: Publish): Deliveries["observed"] =>
  (publication) =>
    Effect.gen(function* () {
      const { payload, asked } = publication
      const outcome = yield* publish({ ...publication, payload: structuredClone(payload), asked: structuredClone(asked) })
      if (outcome === "limited") {
        const activity = activityOf(state, publication.area, publication.cause)
        yield* report(activity, "deliveries-limited")
      }
    })

export const queueLimits = Object.freeze({ waiting: WAITING_LIMIT, workers: WORKERS })
