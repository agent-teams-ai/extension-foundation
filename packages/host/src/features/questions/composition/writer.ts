import { Effect, Semaphore } from "effect"
import { awaitWrites, hasWrites } from "../application/records/writes.ts"
import { rangeOf } from "../application/records/records.ts"
import type { Env } from "../application/records/records.ts"
import type { StorageFailure } from "../application/ports/failures.ts"
import type { changesOf } from "./changes.ts"

/** The existing question writer excludes late writers without holding other areas' permits. */
export function writerOf(env: Env, lock: Semaphore.Semaphore, changes: ReturnType<typeof changesOf>) {
  const dirty = new Set<string>()
  let active = 0
  const flush = () => {
    if (active !== 0) {return}
    const areas = [...dirty]
    dirty.clear()
    Effect.runSync(Effect.forEach(areas, changes.emit, { discard: true }))
  }
  env.writing.changed = (key) => { dirty.add(decodeURIComponent(key.split("/").at(0)!)); flush() }
  function written<A, E>(area: string, work: Effect.Effect<A, E>): Effect.Effect<A, E | StorageFailure> {
    const range = rangeOf(area)
    const matches = (key: string) => key >= range.from && key < range.to
    return Effect.gen(function* () {
      yield* awaitWrites(env.writing, matches)
      const next = yield* lock.withPermit(Effect.suspend((): Effect.Effect<{ readonly retry: true } | { readonly retry: false; readonly value: A }, E> => {
        if (hasWrites(env.writing, matches)) {return Effect.succeed({ retry: true as const })}
        active += 1
        const limited = [...env.limited].join(";")
        return work.pipe(Effect.map((value) => ({ retry: false as const, value })), Effect.ensuring(Effect.sync(() => {
          if ([...env.limited].join(";") !== limited) {dirty.add(area)}
          active -= 1
        })))
      })).pipe(Effect.ensuring(Effect.sync(flush)))
      return next.retry ? yield* written(area, work) : next.value
    })
  }
  return { written }
}
