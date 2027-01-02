import { Effect } from "effect"
import { parseQuestion } from "../../domain/merge.ts"
import { grantsOfAnswer } from "../../domain/to-grants.ts"
import { listRaw } from "./records.ts"
import type { Env } from "./records.ts"

/** Called under this module's existing lock. Absence alone is never a previous-writer fence. */
export const recoverClaims = (env: Env, area: string) => Effect.gen(function* () {
  if (env.recovered.has(area)) {return}
  const owner = yield* env.session.exclusiveOwner
  const pending = new Map<string, string[]>()
  for (const record of yield* listRaw(env, area)) {
    const question = parseQuestion(record.value)
    if (question === undefined || question.key.area !== area) {
      return yield* env.failures.storage(new Error("claim recovery requires valid question records"))
    }
    if (question.given !== undefined && question.applied !== true) {
      const ids = pending.get(question.key.plugin) ?? []
      ids.push(...grantsOfAnswer(record.key, question, question.given).map(({ id }) => id))
      pending.set(question.key.plugin, ids)
    }
  }
  yield* env.grants.recoverClaims(area, [...pending].map(([plugin, ids]) => ({ plugin, ids })), owner)
  env.recovered.add(area)
})
