import { Effect, Exit, Option } from "effect"
import { prefixRange, recordKey } from "../../domain/event-record.ts"
import { LONGEST_DELAY, retryDelay } from "../../domain/retry-times.ts"
import { applyIdle, restore } from "./events.ts"
import type { Area, EventEnv, Roots } from "./events.ts"
import { PERSIST_WAIT } from "./event-persistence.ts"

/** One original read per area, including after an expired waiter. */
export const loadEvents = (env: EventEnv, counters: Roots, area: Area): Effect.Effect<boolean> =>
  Effect.gen(function* () {
    if (area.closed) { return false }
    if (area.reading?.pending === true) { return false }
    const reading = area.reading ??= {
      promise: Promise.resolve().then(() => env.storage.list("events", prefixRange(recordKey(area.name)))),
      touched: new Set<string>(), pending: true,
    }
    const finished = (): void => { reading.pending = false }
    void reading.promise.then(finished, finished)
    const current = () => !area.closed && area.reading === reading
    const listed = yield* Effect.exit(Effect.tryPromise(() => reading.promise).pipe(Effect.timeoutOption(PERSIST_WAIT)))
    if (!current()) { return area.loaded }
    if (Exit.isFailure(listed)) {
      delete area.reading
      yield* Effect.logWarning("stored events could not be read", { area: area.name })
      return false
    }
    if (Option.isNone(listed.value)) { return false }
    let broken = 0
    for (const found of listed.value.value) {
      if (!reading.touched.has(found.key) && !restore(counters, area, found)) { broken += 1 }
    }
    const restored = yield* Effect.exit(env.rootLifetime.restored(area.name, broken === 0))
    if (Exit.isFailure(restored)) {return false}
    area.loaded = true
    delete area.reading
    for (let index = 0; index < broken; index += 1) {
      yield* env.diagnostics.record(area.name, { code: "event-broken", activity: env.newActivity() })
    }
    yield* applyIdle(env, counters, area)
    area.wake()
    return true
  })

export const retryLoad = (env: EventEnv, counters: Roots, area: Area): Effect.Effect<void> =>
  Effect.gen(function* () {
    const needsLoading = () => !area.loaded
    for (let tries = 1; needsLoading() && !area.closed; tries += 1) {
      yield* Effect.sleep(retryDelay(tries) ?? LONGEST_DELAY)
      if (needsLoading()) { yield* loadEvents(env, counters, area) }
    }
    area.loading = false
  })
