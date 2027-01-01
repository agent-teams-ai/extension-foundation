import { cleanupRequest } from "./cleanup-request.ts"
import { Effect, RcMap, Semaphore } from "effect"
import { makeCollectionState } from "./manifest-collection.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { InstallationCustody } from "../ports/custody.ts"
import type { StorageFailure, Failures } from "../ports/failures.ts"

// The turnstile closes admission as soon as a selection queues, avoiding writer starvation.
const CAPACITY = 1024
const WAIT = 10_000

export const makeCustody = (failures: Failures, claimStage: InstallationCustody["claimStage"], available: (key: import("../ports/installation.ts").PluginKey, set: string, digest: string) => Effect.Effect<void, StorageFailure>, settleCleanup: InstallationCustody["cleanupRejected"]) => Effect.gen(function* () {
  const { collection, collected, released } = makeCollectionState()
  const admissions = new Map<string, symbol>()
  const admission: InstallationCustody["admission"] = key => {
    const at = recordKey(key.area, key.plugin)
    const known = admissions.get(at)
    if (known !== undefined) {return known}
    const token = Symbol()
    admissions.set(at, token)
    return token
  }
  const holds = new Set<{ readonly key: import("../ports/installation.ts").PluginKey; readonly set: string; readonly digest: string }>()
  const owners = yield* RcMap.make({ lookup: (_key: string) => Effect.gen(function* () {
    return { admission: yield* Semaphore.make(1), writers: yield* Semaphore.make(CAPACITY) }
  }) })
  const share: InstallationCustody["share"] = (key, use) => Effect.scoped(Effect.gen(function* () {
    const owner = yield* RcMap.get(owners, recordKey("installation", key.area, key.plugin))
    yield* owner.admission.withPermit(owner.writers.takeScoped(1))
    return yield* Effect.uninterruptible(use)
  }))
  const exclusive = <A, E, R>(resource: string, target: string, close: () => void, use: Effect.Effect<A, E, R>) => Effect.scoped(Effect.gen(function* () {
    const owner = yield* RcMap.get(owners, resource)
    yield* owner.admission.withPermit(Effect.gen(function* () {
      close()
      yield* owner.writers.takeScoped(CAPACITY)
    })).pipe(Effect.timeoutOrElse({
        duration: WAIT,
        orElse: () => Effect.fail(failures.storage({ code: "owner-busy", target })),
    }))
    return yield* Effect.uninterruptible(use)
  }))
  const change: InstallationCustody["change"] = (key, use) => exclusive(
    recordKey("installation", key.area, key.plugin), key.plugin,
    () => { admissions.set(recordKey(key.area, key.plugin), Symbol()) }, use,
  )
  const manifests: InstallationCustody["manifests"] = (area, use) => exclusive(recordKey("manifests", area), area, () => {}, use)
  const retain: InstallationCustody["retain"] = (key, set, digest) => Effect.asVoid(Effect.acquireRelease(
    share(key, manifests(key.area, Effect.gen(function* () {
      yield* available(key, set, digest)
      const hold = { key: { ...key }, set, digest }
      holds.add(hold)
      return hold
    }))),
    hold => Effect.sync(() => { holds.delete(hold); released(hold.key.area) }),
  ))
  const cleanupRejected: InstallationCustody["cleanupRejected"] = (key, target, use) => Effect.flatMap(
    Effect.try({ try: () => cleanupRequest(key, target), catch: failures.storage }),
    captured => change(captured.key, Effect.andThen(Effect.sync(() => { released(captured.key.area) }), settleCleanup(captured.key, captured.target, use)).pipe(Effect.ensuring(Effect.sync(() => { released(captured.key.area) })))),
  )
  return { cleanupRejected, requestCollection: released, collection, collected, claimStage, share, change, retain, admission, manifests, holds: area => [...holds].filter(hold => hold.key.area === area).map(hold => ({ ...hold, key: { ...hold.key } })) } satisfies InstallationCustody
})
