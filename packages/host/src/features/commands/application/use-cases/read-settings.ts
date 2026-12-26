import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import { installed } from "./installed.ts"
import type { Deciding } from "./installed.ts"

export function readSettings(deciding: Deciding, state: AreaState, plugin: string, by: Subject) {
  return Effect.flatMap(installed(deciding, state.area, plugin), (key) => deciding.permissions.settings.read(key, by))
}
