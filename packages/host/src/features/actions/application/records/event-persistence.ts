import { Effect, Fiber } from "effect"
import { LONGEST_DELAY, retryDelay } from "../../domain/retry-times.ts"
import { parseEventRecord } from "../../domain/event-record.ts"
import type { EventRecord } from "../../domain/event-record.ts"
import type { Storage } from "../ports/storage.ts"
import { sameJson } from "../operation/values.ts"
import type { Area, EventEnv, Open } from "./events.ts"

export const PERSIST_WAIT = 1_000
type Written = { readonly kind: "saved" | "removed" | "failed" | "conflict"; readonly revision: number | "absent" }
const identityOf = ({ data, observed, cause, outer, at, chain }: EventRecord) => ({ data, observed, cause, outer, at, chain })

/** The value and expected revision belong to this write, never to a later listener completion. */
const write = async (storage: Storage, key: string, snapshot: EventRecord, revision: number | "absent"): Promise<Written> => {
  const empty = Object.keys(snapshot.waiting).length === 0
  try {
    if (empty) {
      if (revision === "absent" || await storage.remove("events", key, revision)) {
        return { kind: "removed", revision: "absent" }
      }
    } else {
      const saved = await storage.save({ kind: "events", key, value: snapshot, expected: revision })
      if (saved.saved) {
        return { kind: "saved", revision: saved.revision }
      }
    }
  } catch {
    // A lost reply is reconciled only after the original promise settles.
  }
  const current = await storage.read("events", key)
  if (current !== undefined) {
    const parsed = parseEventRecord(current.value)
    if (parsed === undefined || !sameJson(identityOf(snapshot), identityOf(parsed))) {
      return { kind: "conflict", revision }
    }
  }
  return { kind: current === undefined && empty ? "removed" : "failed", revision: current?.revision ?? "absent" }
}

const saveChanges = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    while (area.open.get(open.key) === open && open.unsaved && !open.conflicted) {
      const version = open.version
      const retired = open.retired
      const revision = open.revision
      const value: EventRecord = { ...open.record,
        waiting: Object.fromEntries([...open.waiting].map(([id, { tries, next }]) => [id, { tries, next }])),
      }
      const written = yield* Effect.tryPromise(() => write(env.storage, open.key, value, revision)).pipe(
        Effect.orElseSucceed((): Written => ({ kind: "failed", revision: open.revision })),
      )
      if (area.open.get(open.key) !== open) {
        return
      }
      open.revision = written.revision
      if (written.kind === "conflict") {
        open.conflicted = true
        return
      }
      if (written.kind === "failed") {
        return
      }
      open.retired -= retired
      open.release(retired)
      open.unsaved = open.version !== version
      if (written.kind === "removed" && !open.unsaved) {
        area.reading?.touched.add(open.key)
        area.open.delete(open.key)
      }
    }
  }).pipe(Effect.ensuring(Effect.sync(() => { delete open.saving })))

/** Waiting is bounded; the original writer and its permit remain owned after the wait expires. */
export const flush = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    if (open.conflicted || area.open.get(open.key) !== open || (area.closed && open.saving === undefined)) { return }
    const fiber = yield* Effect.uninterruptible(Effect.gen(function* () {
      if (open.saving !== undefined) {
        return open.saving
      }
      const work = open.lock.withPermit(saveChanges(env, area, open)).pipe(Effect.uninterruptible)
      const started = yield* Effect.forkIn(work, env.scope, { uninterruptible: true })
      open.saving = started
      return started
    }))
    yield* Fiber.await(fiber).pipe(Effect.timeoutOption(PERSIST_WAIT))
  })

// Persistence retries do not return a finished listener to its lane.
const saveAgain = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    const retryable = () => area.open.get(open.key) === open && (open.unsaved || open.recover !== undefined) && !area.closed && !open.conflicted
    for (let tries = 1; retryable(); tries += 1) {
      yield* Effect.sleep(retryDelay(tries) ?? LONGEST_DELAY)
      if (!retryable()) { break }
      if (open.recover !== undefined) {
        yield* open.recover
      } else if (open.unsaved) {
        yield* flush(env, area, open)
      }
    }
  }).pipe(Effect.ensuring(Effect.sync(() => { open.retrying = false })))

export const keep = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    open.version += 1
    open.unsaved = true
    if (open.conflicted) { return }
    yield* flush(env, area, open)
    yield* retryPersistence(env, area, open)
  })

export const retryPersistence = (env: EventEnv, area: Area, open: Open): Effect.Effect<void> =>
  Effect.gen(function* () {
    if ((open.unsaved || open.recover !== undefined) && !open.retrying && !area.closed && !open.conflicted) {
      open.retrying = true
      yield* Effect.forkIn(saveAgain(env, area, open), env.scope)
    }
  })
