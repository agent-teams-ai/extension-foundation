import { implement } from "@get-modular/effect"
import { Effect, Semaphore } from "effect"
import type { Env } from "../application/records/records.ts"
import { applyAnswer } from "../application/use-cases/apply-answer.ts"
import { ask } from "../application/use-cases/ask.ts"
import { checkAnswer } from "../application/use-cases/check-answer.ts"
import { list } from "../application/use-cases/list.ts"
import { moveQuestionObject } from "../application/use-cases/move-question-object.ts"
import { removeAllQuestions } from "../application/use-cases/remove-all-questions.ts"
import type { Questions } from "../contracts/questions.ts"
import { failures } from "./failures.ts"
import type { QuestionsPorts } from "./questions.contracts.ts"
import { questionsDeclaration } from "./questions.declaration.ts"

export type { QuestionsPorts } from "./questions.contracts.ts"

// Writes run one at a time: two finishers of one answer could grant a used consent again.
function questionsOf(env: Env, lock: Semaphore.Semaphore): Questions {
  const alone = Semaphore.withPermit(lock)
  return Object.freeze({
    ask: (question) => alone(ask(env, question)),
    list: (area) => alone(list(env, area)),
    answer: (area, given) => Effect.andThen(checkAnswer(env, area, given), alone(applyAnswer(env, area, given))),
    removeAll: (key) => alone(removeAllQuestions(env, key)),
    moveObject: (area, from, to) => alone(moveQuestionObject(env, area, from, to)),
  } satisfies Questions)
}

export const questionsModule = implement<QuestionsPorts>()(questionsDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const { storage, grants, rights, history } = dependencies
    const lock = yield* Semaphore.make(1)
    const questions = questionsOf({ storage, grants, rights, history, failures, limited: new Set() }, lock)
    return { instance: questions, capabilities: { "extension-foundation/host/questions": questions } }
  }),
)
