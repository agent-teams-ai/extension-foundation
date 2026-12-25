import type { CleanupReport, PluginKey, PluginRecord, Plugins } from "../ports/instance.ts"

export const recordId = (key: PluginKey): string => `${key.area}\u0000${key.plugin}`
export const nothing: CleanupReport = Object.freeze({ complete: true, settled: true, debts: Object.freeze([]) })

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

/** A plugin whose stop left something behind, or could not report. */
export interface StopDebt {
  readonly key: PluginKey
  readonly debts: readonly unknown[]
}

/** Closing the Host: no new starts, every plugin stops at the same time. */
export async function shutdown<Ports>(plugins: Plugins<Ports>): Promise<readonly StopDebt[]> {
  plugins.phase = "closing"
  const stops = [...plugins.records]
    .filter(([, record]) => record.state !== "failed")
    .map(async ([id, record]): Promise<StopDebt> => {
      const [area = "", plugin = ""] = id.split("\u0000")
      const debts = await stopRecord(plugins, id, record).then(
        (report) => report.debts,
        (error: unknown) => [error],
      )
      return { key: { area, plugin }, debts }
    })
  const stopped = await Promise.all(stops)
  plugins.records.clear()
  plugins.phase = "closed"
  return stopped.filter(({ debts }) => debts.length > 0)
}
