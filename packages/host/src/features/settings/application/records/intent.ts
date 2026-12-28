import { Effect } from "effect"
import { retire } from "./cleanup.ts"
import type { Owner } from "./cleanup.ts"
import { keyOf, loadRecord, saveRecord, writeRecord } from "./records.ts"
import type { Loaded, Sources } from "./records.ts"

/** Failed or conflicting work never removes a possibly selected binding. */
export const abandon = (sources: Sources, at: Owner, id: string) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const current = yield* loadRecord(sources, at.key, at.owner)
      if (current.record.pending?.id !== id) {return}
      const { pending, ...rest } = current.record
      const record = { ...rest, retired: retire(rest, pending.refs.map((ref) => ({ ref, settled: false }))) }
      if (yield* saveRecord(sources, { key: keyOf(at.key, at.owner), revision: current.revision, record })) {return}
    }
    return yield* Effect.fail(sources.failures.storage(new Error("settings cleanup keeps changing")))
  })


/** A competing save closes the previous publisher conditionally, without claiming its put completed. */
export const retirePendingSnapshot = (sources: Sources, at: Owner, current: Loaded) =>
  Effect.gen(function* () {
    const { pending, ...rest } = current.record
    if (pending === undefined) {return current}
    const record = { ...rest, retired: retire(rest, pending.refs.map((ref) => ({ ref, settled: false }))) }
    const saved = yield* writeRecord(sources, { key: keyOf(at.key, at.owner), revision: current.revision, record })
    if (!saved.saved) {return yield* Effect.fail(sources.failures.value(at.key.plugin, ["settings changed"]))}
    return { revision: saved.revision, record }
  })
