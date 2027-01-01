import type { ManifestSetting } from "@extension-foundation/core"
import { Effect } from "effect"
import { requireManage, requirePerson } from "../records/guard.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { Deciding } from "./installed.ts"
import { installed } from "./installed.ts"

export const reviewSettings = <Review extends object>(deciding: Deciding, state: AreaState, request: {
  readonly plugin: string; readonly owner: "person" | "everyone"; readonly by: Subject
  readonly review: (key: { readonly area: string; readonly plugin: string }) => Effect.Effect<Review, unknown>
}) => Effect.gen(function* () {
  yield* requirePerson(deciding, request.by)
  if (request.owner === "everyone") {yield* requireManage(deciding, state.area, request.by)}
  const key = yield* installed(deciding, state.area, request.plugin)
  const installation = yield* deciding.installations.get(key)
  if (installation === undefined) {return yield* Effect.fail(deciding.failures.notFound(request.plugin))}
  const manifest = yield* deciding.installations.manifest(state.area, installation.digest)
  const review = yield* request.review(key)
  const current = yield* deciding.installations.get(key)
  if (current?.installationId !== installation.installationId || current.revision !== installation.revision) {return yield* Effect.fail(deciding.failures.revision(request.plugin))}
  if (request.owner === "everyone") {yield* requireManage(deciding, state.area, request.by)}
  // A management form contains one owner only; values and secrets remain H2-owned projections.
  const fields: readonly ManifestSetting[] = manifest.settings.filter((field) => field.for === request.owner)
  return { ...review, fields }
})
