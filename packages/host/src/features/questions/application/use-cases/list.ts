import { Effect } from "effect"
import { canAnswerOnce } from "../../domain/to-grants.ts"
import { MAX_OPEN } from "../../domain/merge.ts"
import { finishQuietly } from "../records/finish.ts"
import { listQuestions, prefixOf } from "../records/records.ts"
import type { Env, Held } from "../records/records.ts"

const published = ({ record, question }: Held) => {
  const { given: _given, ...rest } = question
  return Object.freeze({ ...rest, id: record.key, canAnswerOnce: canAnswerOnce(question) })
}

/** Open questions of an area; claimed answers are finished first. */
export const list = (env: Env, area: string) =>
  Effect.gen(function* () {
    const open: Held[] = []
    for (const held of yield* listQuestions(env, area)) {
      if (held.question.given === undefined) {
        open.push(held)
      } else {
        yield* finishQuietly(env, held)
      }
    }
    const counts = new Map<string, number>()
    for (const { question } of open) {
      counts.set(question.key.plugin, (counts.get(question.key.plugin) ?? 0) + 1)
    }
    const limited = [...counts]
      .filter(([plugin, count]) => count >= MAX_OPEN && env.limited.has(prefixOf(area, plugin)))
      .map(([plugin]) => plugin)
    return { items: open.map(published), limited }
  })
