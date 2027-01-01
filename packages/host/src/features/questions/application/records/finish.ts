import { Effect } from "effect"
import { decisionOfAnswer, grantsOfAnswer } from "../../domain/to-grants.ts"
import { removeQuestion, saveQuestion } from "./records.ts"
import type { Env, Held } from "./records.ts"
import type { ValueFailure } from "../ports/failures.ts"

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
    const grants = grantsOfAnswer(record.key, question, given)
    let expected = record.revision
    let refused: ValueFailure | void = void 0
    if (question.applied !== true) {
      refused = yield* env.grants.add(question.key, grants, "claim").pipe(
        Effect.asVoid,
        Effect.catchTag("InvalidValue", (error) => Effect.succeed(error)),
      )
      // Keep the retirement obligation until both grant reclamation and physical removal settle.
      // A lost acknowledgement is recovered by reading this marker; add is never retried after it.
      const revision = yield* saveQuestion(env, record.key, { ...question, applied: true }, record.revision)
      if (revision === false) {return yield* env.failures.storage(new Error("claim retirement revision changed"))}
      expected = revision
    }
    yield* env.grants.retireClaim(question.key, grants.map(({ id }) => id))
    if (!(yield* removeQuestion(env, record.key, expected))) {
      return yield* env.failures.storage(new Error("claim removal revision changed"))
    }
    if (refused !== undefined) {return yield* Effect.fail(refused)}
  })

/** For `list` and `ask`: nobody waits for the refusal of an old answer. */
export const finishQuietly = (env: Env, held: Held) =>
  finishAnswer(env, held).pipe(
    Effect.catchTag("InvalidValue", (error) => Effect.logWarning("answer not granted", { problems: error.problems })),
  )
