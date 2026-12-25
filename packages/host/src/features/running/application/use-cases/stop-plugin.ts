import { Effect } from "effect"
import { nothing, recordId, stopRecord } from "../records/plugin-records.ts"
import type { CleanupReport, PluginKey, Plugins } from "../ports/instance.ts"

export function stopPlugin<Ports>(plugins: Plugins<Ports>, key: PluginKey): Effect.Effect<CleanupReport> {
  return Effect.suspend(() => {
    const id = recordId(key)
    const record = plugins.records.get(id)
    if (record === undefined || record.state === "failed") {
      return Effect.succeed(nothing)
    }
    const report = stopRecord(plugins, id, record)
    return Effect.promise(() => report)
  })
}
