import { Effect } from "effect"
import type { CleanupReport, PluginKey, PluginRecord, Plugins } from "../ports/instance.ts"

export const recordId = (key: PluginKey): string => `${key.area}\u0000${key.plugin}`
const nothing: CleanupReport = Object.freeze({ complete: true, settled: true, debts: Object.freeze([]) })

async function cleanup<Ports>(plugins: Plugins<Ports>, id: string, record: PluginRecord): Promise<CleanupReport> {
  // The runtime waits for calls in flight: refuse new ones first, then abort, then wait.
  const closing = record.runtime?.close()
  record.controller.abort()
  await closing
  const report = await record.owner.close()
  if (plugins.records.get(id) === record) {
    plugins.records.delete(id)
  }
  if (record.abandoned.size === 0) {
    return report
  }
  return Object.freeze({ complete: false, settled: true, debts: Object.freeze([...report.debts, ...record.abandoned]) })
}

/** One cleanup per record; every caller gets its report. `stopping` is written before this returns. */
export function stopRecord<Ports>(plugins: Plugins<Ports>, id: string, record: PluginRecord): Promise<CleanupReport> {
  if (record.stopping !== undefined) {
    return record.stopping
  }
  const done = Promise.withResolvers<CleanupReport>()
  record.stopping = done.promise
  record.state = "stopping"
  cleanup(plugins, id, record).then(done.resolve, done.reject)
  return done.promise
}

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

/** Closing the Host: no new starts, every plugin stops at the same time. */
export async function shutdown<Ports>(plugins: Plugins<Ports>): Promise<void> {
  plugins.phase = "closing"
  const stops = [...plugins.records]
    .filter(([, record]) => record.state !== "failed")
    .map(([id, record]) => stopRecord(plugins, id, record))
  await Promise.allSettled(stops)
  plugins.records.clear()
  plugins.phase = "closed"
}
