import { Effect } from "effect"
import { cleanupCapacity, cleanupOwner, retire } from "../records/cleanup.ts"
import type { PluginKey } from "../ports/neighbours.ts"
import { listPlugin, saveRecord, removeRecord, loadRecord } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

/** Close publication before touching the vault. A tombstone excludes late owner CAS, including absent-record ABA. */
export const removeSettings = (sources: Sources, key: PluginKey, what: "secrets" | "all", purge = false) =>
  Effect.gen(function* () {
    for (let tried = 0; tried < 16; tried += 1) {
      let changed = false
      for (const found of yield* listPlugin(sources, key)) {
        const { pending, ...rest } = found.record
        const retired = retire(rest, [
          ...Object.values(rest.secrets).map(({ ref }) => ({ ref, settled: true })),
          ...(pending?.refs ?? []).map((ref) => ({ ref, settled: false })),
        ])
        if (retired.length > cleanupCapacity) {
          return yield* Effect.fail(sources.failures.storage(new Error("secret cleanup capacity exhausted")))
        }
        const record = { ...rest, values: what === "all" ? {} : rest.values, secrets: {}, retired, closed: true }
        const unchanged = rest.closed === true && pending === undefined && Object.keys(rest.secrets).length === 0 &&
          (what === "secrets" || Object.keys(rest.values).length === 0)
        if (!unchanged && !(yield* saveRecord(sources, { key: found.key, revision: found.revision, record }))) {
          changed = true
          continue
        }
        // The owner is encoded in the last path component. Decode only our own closed record key.
        const parts = found.key.split("/")
        const owner = decodeURIComponent(parts.at(-2)!)
        yield* cleanupOwner(sources, { key, owner })
        if (what === "all" && purge) {
          const cleaned = yield* loadRecord(sources, key, owner)
          if (typeof cleaned.revision === "number") {
            changed = !(yield* removeRecord(sources, { key: found.key, revision: cleaned.revision })) || changed
          }
        }
      }
      if (!changed) {return}
    }
    return yield* Effect.fail(sources.failures.storage(new Error("the settings keep changing")))
  })
