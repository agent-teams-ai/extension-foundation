import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { settingsAuthorization } from "../records/settings-admission.ts"
import type { AreaState } from "../records/area-state.ts"
import { note, requireManage, requirePerson } from "../records/guard.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

export interface Saving {
  readonly plugin: string
  readonly values: { readonly [name: string]: Json }
  readonly by: Subject
  readonly shown?: { readonly [secret: string]: readonly string[] }
}

// A field for everyone changes what all of the area read.
const forEveryone = (deciding: Deciding, state: AreaState, { plugin, values }: Saving) =>
  Effect.gen(function* () {
    const found = yield* deciding.installations.get({ area: state.area, plugin })
    if (found === undefined) {
      return yield* Effect.fail(deciding.failures.notFound(plugin))
    }
    const { settings } = yield* deciding.installations.manifest(state.area, found.digest)
    return settings.some((setting) => setting.for === "everyone" && Object.hasOwn(values, setting.name))
  })

export function saveSettings(deciding: Deciding, state: AreaState, saving: Saving) {
  return Effect.gen(function* () {
    const { plugin, values, by, shown } = saving
    yield* requirePerson(deciding, by)
    const key = yield* installed(deciding, state.area, plugin)
    const selected = yield* deciding.installations.get(key)
    if (selected === undefined) {return yield* Effect.fail(deciding.failures.notFound(plugin))}
    const shared = yield* forEveryone(deciding, state, saving)
    if (shared) {
      yield* requireManage(deciding, state.area, by)
    }
    // Names only: a value may be a secret.
    const what = `settings ${Object.keys(values).join(",")}`
    yield* note(deciding, { area: state.area, plugin, by, what, objects: [] })
    // This is the final rights check for this bounded admission, after the audit await.
    yield* requirePerson(deciding, by)
    if (shared) {yield* requireManage(deciding, state.area, by)}
    yield* deciding.permissions.settings.saveAdmitted(key, by, { values, installationId: selected.installationId, installationRevision: selected.revision,
      ...(shown === undefined ? {} : { shown }) }, settingsAuthorization(deciding, state.area, by, shared))
  })
}
