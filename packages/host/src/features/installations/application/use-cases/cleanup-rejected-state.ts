import { Effect } from "effect"
import { keyParts, prefixRange, recordKey } from "../../domain/record-key.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { RejectedCleanupWitness } from "../ports/state-sets.ts"
import type { CleanupTarget, PluginKey } from "../ports/installation.ts"
import { listRecords } from "../records/access.ts"
import { protectedSets } from "../records/protected-sets.ts"
import { removeOne } from "../records/remove-state.ts"
import type { States } from "../records/state-lookup.ts"

export const cleanupRejectedState = (states: States, inputKey: PluginKey, inputTarget: CleanupTarget, before: (witness: RejectedCleanupWitness) => Effect.Effect<void, StorageFailure>) => states.custody.cleanupRejected(inputKey, inputTarget, ({ key, target }) =>
  Effect.suspend(() => {
    let active = true
    const witness = Object.freeze({ key, target, check: Effect.suspend(() => active ? Effect.void :
      Effect.fail(states.records.failures.storage({ code: "cleanup-witness-closed", target: key.plugin }))) })
    return Effect.gen(function* () {
      const at = recordKey(key.area, key.plugin, target.data)
      const protectedNow = Effect.gen(function* () {
        const held = yield* protectedSets(states.records, key, false)
        if (held.has(target.data) || states.custody.holds(key.area).some(one => one.key.plugin === key.plugin && one.set === target.data) || states.memory.staging.has(at)) {
          return yield* states.records.failures.storage({ code: "cleanup-protected", target: key.plugin })
        }
      })
      yield* protectedNow
      yield* before(witness)
      yield* witness.check
      const rows = yield* listRecords(states.records, "state", prefixRange(at))
      if (rows.length > 100_000) {return yield* states.records.failures.storage({ code: "cleanup-inventory-limit", target: key.plugin })}
      let count = 0
      for (const row of rows) {
        const valid = yield* Effect.try({ try: () => row.key.startsWith(at) && keyParts(row.key).length === 6 && recordKey(...keyParts(row.key)) === row.key, catch: states.records.failures.storage })
        if (!valid) {return yield* states.records.failures.storage({ code: "cleanup-corrupt-key", target: key.plugin })}
        yield* protectedNow
        yield* removeOne(states, row.key)
        if (++count % 64 === 0) {yield* Effect.yieldNow}
      }
      for (const row of [...states.memory.session.keys(), ...states.memory.live.keys()]) {
        if (row.startsWith(at)) { yield* protectedNow; yield* removeOne(states, row) }
      }
      if ((yield* listRecords(states.records, "state", prefixRange(at))).length !== 0) {
        return yield* states.records.failures.storage({ code: "cleanup-not-empty", target: key.plugin })
      }
      yield* protectedNow
    }).pipe(Effect.ensuring(Effect.sync(() => { active = false })))
  }))
