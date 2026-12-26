import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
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
    if (yield* forEveryone(deciding, state, saving)) {
      yield* requireManage(deciding, state.area, by)
    }
    // Names only: a value may be a secret.
    const what = `settings ${Object.keys(values).join(",")}`
    yield* note(deciding, { area: state.area, plugin, by, what, objects: [] })
    yield* deciding.permissions.settings.save(key, by, values, shown)
  })
}
