import { Effect } from "effect"
import type { Permissions } from "../ports/permissions.ts"
import type { PluginData } from "../ports/records.ts"

interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}

/** Grants, then questions, then states. Each step may be repeated, so the whole may. */
export function moveObject(
  { permissions, data }: { readonly permissions: Permissions; readonly data: PluginData },
  area: string,
  { from, to }: { readonly from: ObjectId; readonly to: ObjectId | undefined },
) {
  return Effect.gen(function* () {
    yield* permissions.grants.moveObject(area, from, to)
    yield* permissions.questions.moveObject(area, from, to)
    yield* data.moveObject(area, from, to)
  })
}
