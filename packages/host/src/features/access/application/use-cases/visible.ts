import { Effect } from "effect"
import { isObjectIds, sameObject } from "../../domain/objects.ts"
import type { ObjectId } from "../../domain/objects.ts"
import type { AccessRequest } from "../ports/access.ts"
import type { Granted } from "../decision/grant-step.ts"
import { promised, refused } from "../decision/read.ts"
import type { Env } from "../decision/run.ts"
import { settle } from "../decision/settle.ts"

const keyOf = ({ type, id }: ObjectId): string => JSON.stringify([type, ...id])

const has = (objects: readonly ObjectId[], object: ObjectId): boolean =>
  objects.some((other) => sameObject(other, object))

/** Nearest first: a "no" hides, a granted object shows. */
function seen(granted: Granted, chain: readonly ObjectId[]): boolean {
  const { objects, denied } = granted
  for (const object of chain) {
    if (has(denied, object)) {
      return false
    }
    if (objects !== "every" && has(objects, object)) {
      return true
    }
  }
  return objects === "every"
}

const rowSeen = (env: Env, on: { readonly area: string; readonly granted: Granted }, row: ObjectId) => {
  const { area, granted } = on
  // The row itself answers without its containers.
  if (has(granted.denied, row) || (granted.objects !== "every" && has(granted.objects, row))) {
    return Effect.succeed(seen(granted, [row]))
  }
  if (granted.denied.length === 0 && (granted.objects === "every" || granted.objects.length === 0)) {
    return Effect.succeed(granted.objects === "every")
  }
  return Effect.flatMap(
    promised(() => env.rights.containers(area, row)),
    (containers) => isObjectIds(containers)
      ? Effect.succeed(seen(granted, [row, ...containers]))
      : refused("port"),
  )
}

export function visible(env: Env, request: AccessRequest, rows: readonly ObjectId[]): Effect.Effect<readonly boolean[]> {
  const nothing = rows.map(() => false)
  return Effect.gen(function* () {
    const settled = yield* settle(env, request)
    if (settled.kind !== "granted") {
      return nothing
    }
    const { granted } = settled
    const different = new Map(rows.map((row) => [keyOf(row), row]))
    const answers = yield* Effect.forEach(
      [...different],
      ([key, row]) => Effect.map(rowSeen(env, { area: request.area, granted }, row), (shown) => [key, shown] as const),
      { concurrency: 8 },
    )
    const shown = new Map(answers)
    return rows.map((row) => shown.get(keyOf(row)) === true)
  }).pipe(Effect.catch(() => Effect.succeed(nothing)), Effect.catchDefect(() => Effect.succeed(nothing)))
}
