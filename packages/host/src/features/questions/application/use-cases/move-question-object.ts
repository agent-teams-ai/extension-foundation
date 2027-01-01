import { Effect } from "effect"
import type { AskedObject } from "../../domain/merge.ts"
import { moveQuestion } from "../../domain/to-grants.ts"
import { listQuestions, removeQuestion, saveQuestion } from "../records/records.ts"
import type { Env, Held } from "../records/records.ts"
import { finishQuietly } from "../records/finish.ts"

const ATTEMPTS = 16

const moveOne = (env: Env, held: Held, from: AskedObject, to: AskedObject | undefined) =>
  Effect.gen(function* () {
    const { record, question } = held
    if (question.given !== undefined) {
      yield* finishQuietly(env, held)
      return true
    }
    const next = moveQuestion(question, from, to)
    if (next === "same") {
      return true
    }
    return next === undefined
      ? yield* removeQuestion(env, record.key, record.revision)
      : (yield* saveQuestion(env, record.key, next, record.revision)) !== false
  })

export const moveQuestionObject = (env: Env, area: string, from: AskedObject, to: AskedObject | undefined) =>
  Effect.gen(function* () {
    // A lost race is repeated over the whole area: a moved record no longer matches.
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const held = yield* listQuestions(env, area)
      const moved = yield* Effect.forEach(held, (one) => moveOne(env, one, from, to))
      if (moved.every(Boolean)) {
        return
      }
    }
    return yield* env.failures.storage(new Error("questions keep changing"))
  })
