import { eligibleStage } from "../records/stage-eligibility.ts"
import { Deferred, Effect } from "effect"
import type { Effect as EffectType } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { prefixRange, recordKey } from "../../domain/record-key.ts"
import { parseManifest } from "../../domain/records.ts"
import { checkStateValue } from "../../domain/state-value.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { StageRequest, StateRecord } from "../ports/state-sets.ts"
import { listRecords } from "../records/access.ts"
import { writeSetRecord } from "../records/set-records.ts"
import type { States } from "../records/state-lookup.ts"

interface Writer { readonly write: (record: StateRecord) => EffectType.Effect<void, StorageFailure> }

/** Pending selection retains cleanup responsibility after a failed callback until I7 fences publication. */
export const stageStateSet = <A, E, R>(states: States, input: StageRequest, use: (writer: Writer) => EffectType.Effect<A, E, R>) =>
  Effect.uninterruptibleMask(restore => restore(Effect.suspend(() => {
    const manifest = parseManifest(jsonCopy(input.manifest))
    if (manifest === undefined) {return Effect.fail(states.records.failures.storage({ code: "stage-manifest" }))}
    const request = { key: { ...input.key }, set: input.set, digest: input.digest, manifest }
    return states.custody.share(request.key, Effect.gen(function* () {
    const at = recordKey(request.key.area, request.key.plugin, request.set)
    const attempt = yield* eligibleStage(states, request)
    const residue = yield* listRecords(states.records, "state", prefixRange(at))
    if (residue.length !== 0) {return yield* states.records.failures.storage({ code: "stage-target-not-empty", target: request.set })}
    yield* states.custody.claimStage(request.key, { attemptId: attempt, set: request.set, digest: request.digest })
    if (states.memory.staging.has(at)) {return yield* states.records.failures.storage({ code: "stage-busy", target: request.set })}
    let open = true
    const writers = new Set<Deferred.Deferred<void>>()
    const writer: Writer = { write: record => Effect.suspend(() => {
      if (!open) {return Effect.fail(states.records.failures.storage({ code: "stage-closed", target: request.set }))}
      const declared = request.manifest.state.find(one => one.id === record.state && one.keep === "always")
      if (declared === undefined || "problems" in checkStateValue(declared.value, record.value)) {
        return Effect.fail(states.records.failures.storage({ code: "stage-value", target: record.state }))
      }
      const done = Deferred.makeUnsafe<void>()
      writers.add(done)
      return Effect.uninterruptible(writeSetRecord(states.records, request.key, request.set, record)).pipe(
        Effect.ensuring(Effect.sync(() => { writers.delete(done); Deferred.doneUnsafe(done, Effect.void) })),
      )
    }) }
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => states.memory.staging.add(at)),
      () => Effect.gen(function* () {
        return yield* restore(use(writer))
      }),
      () => Effect.gen(function* () {
        open = false
        yield* Effect.forEach([...writers], done => Deferred.await(done), { discard: true })
        states.memory.staging.delete(at)
      }),
    )
  }))
  })))
