import type { Json } from "@extension-foundation/core"
import { Cause as Failure, Clock, Deferred, Effect, Exit, Option } from "effect"
import { isHeld } from "../../domain/event-record.ts"
import { retryDelay } from "../../domain/retry-times.ts"
import type { Participant } from "../../domain/participants.ts"
import { activityOf, invoke, permitted, report } from "../operation/context.ts"
import type { Activity } from "../operation/context.ts"
import { applyIdle, keep } from "../records/events.ts"
import { loadEvents, retryLoad } from "../records/event-loading.ts"
import type { Area, Delivery, Entry, EventEnv, Open, Roots } from "../records/events.ts"
import type { Sets } from "./refresh-actions.ts"
import type { Cause } from "../ports/running.ts"

const DELIVERY_MILLIS = 5 * 60 * 1_000

/** `gone` leaves the record; `kept` stays as it is, for the next plan. */
type Outcome = "done" | "gone" | "kept" | "failed"

const childOf = (env: EventEnv, { record }: Open, now: number): Cause => ({
  activity: env.newActivity(),
  root: record.cause.root,
  depth: record.cause.depth + 1,
  deadline: now + DELIVERY_MILLIS,
  subject: record.cause.subject,
})

const payloadOf = ({ id, record }: Open): { readonly payload: Json; readonly asked: Json } => {
  if (!record.observed) {
    const payload = { id, data: record.data }
    return { payload, asked: payload }
  }
  const observed = record.data as { readonly input: Json }
  return { payload: record.data, asked: observed.input }
}

const stopped = (env: EventEnv, area: string, { plugin }: Participant): boolean => {
  const status = env.running.status({ area, plugin })
  return status === "stopped" || status === "stopping"
}

const codeOf = (exit: Exit.Exit<unknown, { readonly code: string }>): string => {
  if (Exit.isSuccess(exit)) {
    return "done"
  }
  if (Exit.hasInterrupts(exit)) {
    return "cancelled"
  }
  const error = Failure.findErrorOption(exit.cause)
  return Option.isSome(error) ? error.value.code : "failed"
}

const started = (env: EventEnv, activity: Activity, open: Open, participant: Participant) => {
  const { plugin, version, id: contribution } = participant
  const { area, cause } = activity
  const line = {
    area,
    activity: cause.activity,
    outer: open.record.outer,
    root: cause.root,
    subject: cause.subject,
    caller: { plugin, version, contribution },
    target: open.name,
    effect: "change" as const,
    objects: [],
  }
  return env.history.start(line).pipe(
    Effect.as(true),
    Effect.catchCause((failure) => (Failure.hasInterruptsOnly(failure) ? Effect.interrupt : Effect.succeed(false))),
  )
}

// The history has the start before the code runs, and the end however the delivery ends; nothing if not started.
const recorded = (env: EventEnv, activity: Activity, open: Open, participant: Participant) =>
  Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      if (!(yield* started(env, activity, open, participant))) {
        return null
      }
      const { payload } = payloadOf(open)
      const remaining = activity.cause.deadline - env.now()
      const timeout = () => Effect.fail(env.failures.call("timeout", "later"))
      const work = remaining <= 0 ? timeout() : invoke(activity, participant, { input: structuredClone(payload) }).pipe(
        Effect.timeoutOrElse({
          duration: remaining,
          orElse: timeout,
        }),
      )
      const exit = yield* Effect.exit(restore(work))
      yield* env.history.finish(activity.cause.activity, { code: codeOf(exit) })
      return exit
    }))

const perform = (given: { readonly env: EventEnv; readonly current: () => boolean }, activity: Activity, open: Open, participant: Participant) =>
  Effect.gen(function* () {
    const { env, current } = given
    if (!current()) {
      return "kept"
    }
    const { asked } = payloadOf(open)
    const decision = yield* permitted(activity, participant, structuredClone(asked))
    if (!current()) {
      return "kept"
    }
    if (!decision.allowed) {
      // A port that did not answer decided nothing: a stored delivery must not be lost for that.
      if (decision.reason === "storage" || decision.reason === "port") {
        return "failed"
      }
      yield* report(activity, "participant-denied", { contribution: participant.id })
      return "gone"
    }
    const exit = yield* recorded(env, activity, open, participant)
    if (exit === null) {
      return "failed"
    }
    if (Exit.hasInterrupts(exit)) {
      return yield* Effect.interrupt
    }
    if (Exit.isSuccess(exit)) {
      return "done"
    }
    if (stopped(env, activity.area, participant)) {
      return "kept"
    }
    yield* report(activity, "observer-failed", { contribution: participant.id })
    return "failed"
  })

const run = (env: EventEnv, area: Area, open: Open, contribution: string): Effect.Effect<Outcome> =>
  Effect.gen(function* () {
    const set = env.sets.get(area.name)
    if (set === undefined) { return "gone" }
    // Before the plan is read: an idle plugin is not in it, and that must not remove the delivery.
    if (isHeld(set.idle, open.name, contribution)) {
      return "kept"
    }
    const listeners = set.plan.observers.get(open.name)
    const participant = listeners?.find(({ id }) => id === contribution)
    if (participant === undefined) {
      return "gone"
    }
    if (stopped(env, area.name, participant)) {
      return "kept"
    }
    if (env.running.status({ area: area.name, plugin: participant.plugin }) !== "running") {
      return "failed"
    }
    const entry = open.waiting.get(contribution)
    const current = () => !area.closed && !open.conflicted && area.open.get(open.key) === open &&
      entry?.phase === "running" && open.waiting.get(contribution) === entry && set.listeners.has(participant)
    if (!current()) { return "kept" }
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => {
        if (!current()) { return }
        const cause = childOf(env, open, env.now())
        return { cause, captured: env.running.capture({ area: area.name, plugin: participant.plugin }, { deadline: cause.deadline }) }
      }),
      (reservation) => {
        if (reservation === undefined) { return Effect.succeed("kept" as const) }
        const { cause, captured } = reservation
        return Effect.acquireUseRelease(
          env.rootLifetime.open(area.name, cause.root),
          (lifetime) => {
            const activity = activityOf(env, area.name, { cause, current, lifetime })
            activity.captured.set(participant.plugin, captured)
            return perform({ env, current }, activity, open, participant)
          },
          (lifetime) => Effect.sync(lifetime.release),
        ).pipe(Effect.orElseSucceed(() => "failed" as const))
      },
      (reservation) => reservation?.captured?.release ?? Effect.void,
    )
  })

interface Finished {
  readonly open: Open
  readonly contribution: string
  readonly entry: Entry
  readonly outcome: Outcome
  /** The plan the delivery started with. */
  readonly seen: ReturnType<Sets["get"]>
}

// Nothing ran and the plan may be the reason: the delivery stays, for this plan or for the next one.
const park = (env: EventEnv, area: Area, { open, contribution, entry, seen }: Finished): void => {
  const set = env.sets.get(area.name)
  if (set === seen || isHeld(set?.idle ?? new Set(), open.name, contribution)) {
    entry.phase = "parked"
    return
  }
  entry.phase = "sleeping"
  area.waiting += 1
  area.wake()
}

const conclude = (env: EventEnv, _counters: Roots, area: Area, finished: Finished) =>
  Effect.gen(function* () {
    const { open, contribution, entry, outcome, seen } = finished
    // A refusal by a plan that was replaced meanwhile is asked again under the new one.
    if (outcome === "kept" || (outcome === "gone" && env.sets.get(area.name) !== seen)) {
      park(env, area, finished)
      return
    }
    const delay = outcome === "failed" ? retryDelay(entry.tries + 1) : undefined
    if (delay === undefined) {
      if (outcome === "failed") {
        const activity = env.newActivity()
        yield* env.diagnostics.record(area.name, { code: "event-dropped", contribution, activity })
      }
      open.waiting.delete(contribution)
      open.retired += 1
    } else {
      entry.tries += 1
      entry.next = (yield* Clock.currentTimeMillis) + delay
      entry.phase = "sleeping"
      area.waiting += 1
      area.wake()
    }
    yield* keep(env, area, open)
  })

const attempt = (env: EventEnv, counters: Roots, area: Area, { key, contribution }: Delivery) =>
  Effect.gen(function* () {
    const open = area.open.get(key)
    const entry = open?.waiting.get(contribution)
    if (area.closed || open === undefined || open.conflicted || entry?.phase !== "queued") {
      return
    }
    entry.phase = "running"
    area.waiting -= 1
    const seen = env.sets.get(area.name)
    const outcome = yield* run(env, area, open, contribution)
    yield* conclude(env, counters, area, { open, contribution, entry, outcome, seen })
  })

/** Queues what is due, oldest event first, and returns the time of the next one. */
const queueDue = (area: Area, now: number): number | undefined => {
  if (area.closed) {
    return undefined
  }
  let earliest: number | undefined
  for (const open of [...area.open.values()].toSorted((left, right) => left.record.at - right.record.at)) {
    if (open.conflicted) { continue }
    for (const [contribution, entry] of open.waiting) {
      if (entry.phase !== "sleeping") {
        continue
      }
      if (entry.next <= now) {
        entry.phase = "queued"
        area.lanes.offer([{ lane: contribution, value: { key: open.key, contribution } }])
      } else {
        earliest = Math.min(earliest ?? entry.next, entry.next)
      }
    }
  }
  return earliest
}

// The signal is made before the times are read, so an earlier time that appears later is not missed.
const sleeper = (area: Area): Effect.Effect<never> =>
  Effect.forever(
    Effect.suspend(() => {
      const signal = Deferred.makeUnsafe<void>()
      area.wake = () => void Deferred.doneUnsafe(signal, Effect.void)
      return Effect.flatMap(Clock.currentTimeMillis, (now) => {
        const next = queueDue(area, now)
        const woken = Deferred.await(signal)
        return next === undefined ? woken : Effect.raceFirst(Effect.sleep(next - now), woken)
      })
    }),
  )

/** The queue and the sleeper of each area; `resume` follows every new plan of an area. */
export function resumeEvents(env: EventEnv, counters: Roots) {
  const areas = new Map<string, Area>()
  const create = (name: string) =>
    Effect.gen(function* () {
      let area: Area | undefined
      const lanes = yield* env.lanes((delivery) =>
        area === undefined ? Effect.void : attempt(env, counters, area, delivery))
      const known = areas.get(name)
      if (known !== undefined) {
        return known
      }
      area = { name, lanes, open: new Map(), waiting: 0, loaded: false, loading: false, closed: false, wake: () => {} }
      areas.set(name, area)
      yield* Effect.forkIn(sleeper(area), env.scope)
      return area
    })
  const areaOf = (name: string): Effect.Effect<Area> =>
    Effect.suspend(() => {
      const known = areas.get(name)
      return known === undefined ? create(name) : Effect.succeed(known)
    })
  const resume = (name: string): Effect.Effect<void> =>
    Effect.gen(function* () {
      const area = yield* areaOf(name)
      if (area.loaded) {
        yield* applyIdle(env, counters, area)
        area.wake()
      } else if (!(yield* loadEvents(env, counters, area)) && !area.loading) {
        area.loading = true
        yield* Effect.forkIn(retryLoad(env, counters, area), env.scope)
      }
    })
  return { areaOf, resume, areas: () => areas.values() }
}
