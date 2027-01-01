import { Effect } from "effect"
import { note, requireManage, requirePerson } from "../records/guard.ts"
import { settingsAuthorization } from "../records/settings-admission.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

/** The caller holds the area queue; the trusted callback is evaluated inside settings custody. */
export const saveSettingsReviewed = <E>(deciding: Deciding, state: AreaState, request: {
  readonly plugin: string; readonly owner: "person" | "everyone"; readonly names: readonly string[]; readonly by: Subject
  readonly save: (key: { readonly area: string; readonly plugin: string }, authorize: () => Promise<boolean>) => Effect.Effect<void, E>
}) => Effect.gen(function* () {
  yield* requirePerson(deciding, request.by)
  const key = yield* installed(deciding, state.area, request.plugin)
  if (request.owner === "everyone") {yield* requireManage(deciding, state.area, request.by)}
  yield* note(deciding, { area: state.area, plugin: request.plugin, by: request.by,
    what: `settings ${request.names.join(",")}`, objects: [] })
  yield* request.save(key, settingsAuthorization(deciding, state.area, request.by, request.owner === "everyone"))
})
