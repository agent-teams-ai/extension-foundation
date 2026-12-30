import { Effect, Semaphore } from "effect"
import { awaitWrites, hasWrites } from "../application/records/writes.ts"
import type { Env } from "../application/records/records.ts"
import type { StorageFailure } from "../application/ports/failures.ts"
import type { changesOf } from "./changes.ts"

/** One existing record writer, with actual Promise custody and notification after permit release. */
export function writerOf(env: Env, lock: Semaphore.Semaphore, changes: ReturnType<typeof changesOf>) {
  const revoked = new Map<string, number>()
  const authorityVersions = new Map<string, number>()
  const invalidate = (key: string) => authorityVersions.set(key, (authorityVersions.get(key) ?? 0) + 1)
  const dirty = new Set<string>()
  let active = 0
  const flush = () => {
    if (active !== 0) {return}
    const areas = [...dirty]
    dirty.clear()
    Effect.runSync(Effect.forEach(areas, changes.emit, { discard: true }))
  }
  env.writing.invalidated = invalidate
  env.writing.changed = (key, retiring) => {
    invalidate(key)
    if (retiring) {revoked.set(key, (revoked.get(key) ?? 0) + 1)}
    dirty.add(decodeURIComponent(key.split("/").at(0)!))
    flush()
  }
  function written<A, E>(area: string, matches: (key: string) => boolean, work: Effect.Effect<A, E>): Effect.Effect<A, E | StorageFailure> {
    return Effect.gen(function* () {
      yield* awaitWrites(env.writing, matches)
      const next = yield* lock.withPermit(Effect.suspend((): Effect.Effect<{ readonly retry: true } | { readonly retry: false; readonly value: A }, E> => {
        if (hasWrites(env.writing, matches)) {return Effect.succeed({ retry: true as const })}
        active += 1
        const session = env.changes
        return work.pipe(Effect.map((value) => ({ retry: false as const, value })),
          Effect.ensuring(Effect.sync(() => { if (env.changes !== session) {dirty.add(area);} active -= 1 })))
      })).pipe(Effect.ensuring(Effect.sync(flush)))
      return next.retry ? yield* written(area, matches, work) : next.value
    })
  }
  const retiring = <A, E>(key: string, work: Effect.Effect<A, E>) => Effect.suspend(() => {
    env.writing.revoking.add(key)
    const before = env.changes
    return work.pipe(Effect.ensuring(Effect.sync(() => {
      env.writing.revoking.delete(key)
      if (env.changes !== before) {env.writing.changed(key, true)}
    })))
  })
  const authority = (key: string): { readonly current: () => boolean; readonly advance: () => boolean } | undefined => {
    const blocked = () => env.writing.revoking.has(key) || env.writing.pending.has(key) || env.writing.failed.has(key)
    if (blocked()) {return undefined}
    let stamp = authorityVersions.get(key) ?? 0
    let valid = true
    const current = () => (valid = valid && !blocked() && (authorityVersions.get(key) ?? 0) === stamp)
    // Called only by this writer after the exact successful once reservation has settled.
    const advance = () => {
      const next = authorityVersions.get(key) ?? 0
      if (!valid || blocked() || next !== stamp + 1) {valid = false; return false}
      stamp = next
      return true
    }
    return { current, advance }
  }
  const settleKey = (key: string) => awaitWrites(env.writing, (candidate) => candidate === key)
  return { written, retiring, authority, settleKey, revocation: (key: string) => revoked.get(key) ?? 0 }
}
