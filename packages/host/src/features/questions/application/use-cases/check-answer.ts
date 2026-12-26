import { Effect, Option } from "effect"
import type { Person, StoredQuestion } from "../../domain/merge.ts"
import { audienceOf } from "../../domain/to-grants.ts"
import type { Env } from "../records/records.ts"
import { shown } from "../records/shown.ts"
import type { Reply } from "../records/shown.ts"

const RIGHTS_LIMIT = 5000

/** No answer, an error or anything but one `true` refuses. */
const manages = (env: Env, by: Person, area: string) =>
  Effect.tryPromise(() => env.rights.may(by, area, [{ action: "host/manage", effect: "change" }])).pipe(
    Effect.map((answers) => answers.length === 1 && answers.at(0) === true),
    Effect.timeoutOption(RIGHTS_LIMIT),
    Effect.map(Option.getOrElse(() => false)),
    Effect.orElseSucceed(() => false),
  )

const allowed = (env: Env, area: string, reply: Reply, question: StoredQuestion) =>
  Effect.gen(function* () {
    const others = reply.everyone === true || question.for !== `person:${reply.by.id}`
    if (others && !(yield* manages(env, reply.by, area))) {
      return yield* env.failures.value("answer", ["not allowed"])
    }
    if (reply.answer === "once" && audienceOf(question, reply.everyone) === "everyone") {
      return yield* env.failures.value("answer", ["everyone cannot be once"])
    }
    if (reply.answer === "once" && question.items.some(({ input }) => input === undefined)) {
      return yield* env.failures.value("answer", ["the input is not known yet"])
    }
  })

/** A person checks first, outside the lock: the rights port may take seconds. */
export const checkAnswer = (env: Env, area: string, reply: Reply) =>
  Effect.gen(function* () {
    if (reply.by.kind !== "person") {
      return yield* env.failures.value("answer", ["not a person"])
    }
    const { question } = yield* shown(env, area, reply)
    yield* allowed(env, area, reply, question)
  })

