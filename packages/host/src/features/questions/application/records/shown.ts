import { Effect } from "effect"
import type { AskedObject, Person } from "../../domain/merge.ts"
import { prefixOf, readQuestion } from "./records.ts"
import type { Env } from "./records.ts"

export interface Reply {
  readonly id: string
  readonly revision: number
  readonly answer: "once" | "session" | "always" | "no" | "closed"
  readonly object?: AskedObject | "every"
  readonly everyone?: true
  readonly by: Person
}

/** The question as the person saw it, not yet answered. */
export const shown = (env: Env, area: string, reply: Reply) =>
  Effect.gen(function* () {
    const held = reply.id.startsWith(prefixOf(area)) ? yield* readQuestion(env, reply.id) : undefined
    return held === undefined || held.question.given !== undefined || held.question.revision !== reply.revision
      ? yield* env.failures.gone(reply.id)
      : held
  })

