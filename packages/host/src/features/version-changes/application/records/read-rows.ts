import type { ManifestState } from "@extension-foundation/core"
import { Effect } from "effect"
import type { DataOf, Dependencies, PluginKey } from "../ports/changes.ts"
import { integrity } from "./integrity.ts"

/** Storage corruption is never row absence. The owner also fences object changes while staging. */
export const readRows = (deps: Dependencies, key: PluginKey, data: DataOf, state: ManifestState) => Effect.gen(function* () {
  const rows = yield* deps.sets.read(key, data.set, state.id)
  yield* integrity(deps, state, rows)
  return rows
})
