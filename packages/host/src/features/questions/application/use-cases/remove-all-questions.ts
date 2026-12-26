import { Effect } from "effect"
import { listRaw, prefixOf, removeQuestion } from "../records/records.ts"
import type { Env } from "../records/records.ts"

const ATTEMPTS = 16

/** Removes everything, also a corrupt record: the caller asks for exactly that. */
export const removeAllQuestions = (env: Env, { area, plugin }: { readonly area: string; readonly plugin: string }) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const records = yield* listRaw(env, area, plugin)
      if (records.length === 0) {
        env.limited.delete(prefixOf(area, plugin))
        return
      }
      yield* Effect.forEach(records, (record) => removeQuestion(env, record.key, record.revision), { discard: true })
    }
    return yield* env.failures.storage(new Error("questions keep changing"))
  })
