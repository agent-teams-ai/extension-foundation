import { randomUUID } from "node:crypto"
import { Effect, Queue, Scope } from "effect"

export const newActivity = (): string => randomUUID()

export interface Lanes<T> {
  /** All or none, in one synchronous step: `false` when they do not all fit. */
  readonly offer: (deliveries: readonly { readonly lane: string; readonly value: T }[]) => boolean
  readonly waiting: () => number
}

export interface QueueOptions<T> {
  readonly workers: number
  readonly limit: number
  readonly run: (value: T) => Effect.Effect<void>
}

// Workers take lanes, not deliveries: one lane runs once at a time and keeps its order.
export const makeLanes = <T>(options: QueueOptions<T>): Effect.Effect<Lanes<T>, never, Scope.Scope> =>
  Effect.gen(function* () {
    const ready = yield* Queue.unbounded<string>()
    const lanes = new Map<string, T[]>()
    let waiting = 0
    const work = Effect.gen(function* () {
      const lane = yield* Queue.take(ready)
      const pending = lanes.get(lane) ?? []
      const value = pending.shift()
      if (value !== undefined) {
        waiting -= 1
        yield* Effect.exit(options.run(value))
      }
      if (pending.length > 0) {
        Queue.offerUnsafe(ready, lane)
      } else {
        lanes.delete(lane)
      }
    })
    const scope = yield* Effect.scope
    for (let worker = 0; worker < options.workers; worker += 1) {
      yield* Effect.forkIn(Effect.forever(work), scope)
    }
    const offer: Lanes<T>["offer"] = (deliveries) => {
      if (waiting + deliveries.length > options.limit) {
        return false
      }
      for (const { lane, value } of deliveries) {
        const pending = lanes.get(lane)
        if (pending === undefined) {
          lanes.set(lane, [value])
          Queue.offerUnsafe(ready, lane)
        } else {
          pending.push(value)
        }
        waiting += 1
      }
      return true
    }
    return { offer, waiting: () => waiting }
  })
