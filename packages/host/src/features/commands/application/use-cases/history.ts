import { Effect } from "effect"
import { refuse, requireManage } from "../records/guard.ts"
import type { Grant, Item, Question } from "../ports/permissions.ts"
import type { Subject } from "../ports/records.ts"
import type { Deciding } from "./installed.ts"

const MOST = 1000

export function readHistory<Held extends Grant, Open extends Question, Entry, Listed extends Item>(
  deciding: Deciding<Held, Open, Entry, Listed>,
  area: string,
  { filter, limit, by }: {
    readonly filter: {
      readonly plugin?: string
      readonly object?: { readonly type: string; readonly id: readonly string[] }
      readonly before?: number
      readonly cursor?: { readonly scope: string; readonly at: number; readonly id: string }
    }
    readonly limit: number
    readonly by: Subject
  },
) {
  return Effect.gen(function* () {
    yield* requireManage(deciding, area, by)
    if (!Number.isInteger(limit) || limit < 1 || limit > MOST) {
      return yield* refuse(deciding, "bad-value")
    }
    const page = yield* deciding.permissions.history.activities({ ...filter, area }, limit)
    yield* requireManage(deciding, area, by)
    return page
  })
}
