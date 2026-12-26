import { Effect } from "effect"
import type { PluginKey } from "../ports/neighbours.ts"
import { inSecrets, listPlugin, removeRecord, saveRecord } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

const removeAttempts = 16

/** Secrets leave the store before their records lose them, so a failure can be repeated. */
export const removeSettings = (sources: Sources, key: PluginKey, what: "secrets" | "all") =>
  Effect.gen(function* () {
    for (let tried = 0; tried < removeAttempts; tried += 1) {
      let changed = false
      for (const found of yield* listPlugin(sources, key)) {
        const refs = Object.values(found.record.secrets).map(({ ref }) => ref)
        yield* Effect.forEach(refs, (ref) => inSecrets(sources, "remove", () => sources.secrets.remove(ref)), {
          discard: true,
        })
        if (what === "all") {
          changed = !(yield* removeRecord(sources, found)) || changed
        } else if (refs.length > 0) {
          const record = { values: found.record.values, secrets: {} }
          changed = !(yield* saveRecord(sources, { key: found.key, revision: found.revision, record })) || changed
        }
      }
      if (!changed) {
        return
      }
    }
    return yield* Effect.fail(sources.failures.storage(new Error("the settings keep changing")))
  })
