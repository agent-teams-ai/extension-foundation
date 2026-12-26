import { Clock, Effect } from "effect"
import { finishAnswer } from "../records/finish.ts"
import { removeQuestion, saveQuestion } from "../records/records.ts"
import type { Env, Held } from "../records/records.ts"
import { shown } from "../records/shown.ts"
import type { Reply } from "../records/shown.ts"

/** The save of `given` with the expected revision is the one place where a race is decided. */
const claim = (env: Env, held: Held, reply: Reply, answer: Exclude<Reply["answer"], "closed">) =>
  Effect.gen(function* () {
    const { record, question } = held
    // Managers have no person of their own: their answer is for everyone.
    const whom = reply.everyone || question.for === "managers" ? "everyone" : question.for
    const given = {
      answer,
      for: whom,
      by: reply.by,
      at: yield* Clock.currentTimeMillis,
      ...(reply.object !== undefined && answer !== "once" && { object: reply.object }),
    }
    const claimed = { ...question, given }
    const revision = yield* saveQuestion(env, record.key, claimed, record.revision)
    return revision === false
      ? yield* env.failures.gone(record.key)
      : { record: { ...record, revision }, question: claimed }
  })

export const applyAnswer = (env: Env, area: string, reply: Reply) =>
  Effect.gen(function* () {
    const held = yield* shown(env, area, reply)
    if (reply.answer === "closed") {
      if (!(yield* removeQuestion(env, held.record.key, held.record.revision))) {
        return yield* env.failures.gone(reply.id)
      }
      return
    }
    yield* finishAnswer(env, yield* claim(env, held, reply, reply.answer))
  })
