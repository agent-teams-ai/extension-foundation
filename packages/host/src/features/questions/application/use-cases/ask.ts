import { Effect, Random } from "effect"
import { freshQuestion, MAX_OPEN, mergeQuestion } from "../../domain/merge.ts"
import type { Asked } from "../../domain/merge.ts"
import { finishQuietly } from "../records/finish.ts"
import { listQuestions, prefixOf, readQuestion, saveQuestion } from "../records/records.ts"
import type { Env, Held } from "../records/records.ts"

const ATTEMPTS = 16

const questionKey = (asked: Asked): string =>
  prefixOf(
    asked.key.area,
    asked.key.plugin,
    asked.caller.contribution,
    asked.target,
    asked.for,
    asked.takesPart ? "part" : "call",
  )

// A removed record starts again at revision 1 in storage. The revision of a question starts at a
// random number instead, so an answer to an old question never fits a new one.
const newRevision = Random.nextIntBetween(1, 2 ** 47)

const store = (env: Env, key: string, asked: Asked, held: Held | undefined) =>
  Effect.gen(function* () {
    if (held !== undefined) {
      const merged = mergeQuestion(held.question, asked)
      return merged === undefined || (yield* saveQuestion(env, key, merged, held.record.revision)) !== false
        ? ("asked" as const)
        : undefined
    }
    const { area, plugin } = asked.key
    if ((yield* listQuestions(env, area, plugin)).length >= MAX_OPEN) {
      env.limited.add(prefixOf(area, plugin))
      return "limited" as const
    }
    const fresh = freshQuestion(asked, yield* newRevision)
    return (yield* saveQuestion(env, key, fresh, "absent")) === false ? undefined : ("asked" as const)
  })

export const ask = (env: Env, asked: Asked) =>
  Effect.gen(function* () {
    const key = questionKey(asked)
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const held = yield* readQuestion(env, key)
      if (held?.question.given !== undefined) {
        yield* finishQuietly(env, held)
        continue
      }
      const result = yield* store(env, key, asked, held)
      if (result !== undefined) {
        return result
      }
    }
    return yield* env.failures.storage(new Error(`question ${key} keeps changing`))
  })
