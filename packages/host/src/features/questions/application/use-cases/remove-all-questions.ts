import { Effect } from "effect"
import { listQuestions, prefixOf, removeQuestion } from "../records/records.ts"
import type { Env } from "../records/records.ts"

const ATTEMPTS = 16

export const removeAllQuestions = (env: Env, { area, plugin }: { readonly area: string; readonly plugin: string }) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const held = yield* listQuestions(env, area, plugin)
      if (held.length === 0) {
        env.limited.delete(prefixOf(area, plugin))
        return
      }
      yield* Effect.forEach(held, ({ record }) => removeQuestion(env, record.key, record.revision), { discard: true })
    }
    return yield* env.failures.storage(new Error("questions keep changing"))
  })
