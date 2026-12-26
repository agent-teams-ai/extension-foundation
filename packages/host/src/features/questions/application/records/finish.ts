import { Effect } from "effect"
import { decisionOfAnswer, grantsOfAnswer } from "../../domain/to-grants.ts"
import { removeQuestion } from "./records.ts"
import type { Env, Held } from "./records.ts"

/**
 * The steps after a claimed answer: history, grants, removal. Each may be repeated after a crash.
 * A plugin with too many grants gets none, and the question goes, so that the next call asks again.
 */
export const finishAnswer = (env: Env, { record, question }: Held) =>
  Effect.gen(function* () {
    const { given } = question
    if (given === undefined) {
      return
    }
    yield* env.history.decided(decisionOfAnswer(record.key, question, given))
    const removed = removeQuestion(env, record.key, record.revision)
    yield* env.grants.add(question.key, grantsOfAnswer(record.key, question, given)).pipe(
      Effect.catchTag("InvalidValue", (error) => Effect.andThen(removed, Effect.fail(error))),
    )
    yield* removed
  })

/** For `list` and `ask`: nobody waits for the refusal of an old answer. */
export const finishQuietly = (env: Env, held: Held) =>
  finishAnswer(env, held).pipe(
    Effect.catchTag("InvalidValue", (error) => Effect.logWarning("answer not granted", { problems: error.problems })),
  )
