import type { CleanupReport, PluginKey, PluginRecord, Plugins } from "../ports/instance.ts"

export const recordId = (key: PluginKey): string => `${key.area}\u0000${key.plugin}`
export const nothing: CleanupReport = Object.freeze({ complete: true, settled: true, debts: Object.freeze([]) })

async function cleanup<Ports>(plugins: Plugins<Ports>, id: string, record: PluginRecord): Promise<CleanupReport> {
  // The runtime waits for calls in flight: refuse new ones first, then abort, then wait.
  const closing = record.runtime?.close()
  record.controller.abort()
  const report = closing === undefined ? await record.owner.close() : await closing
  if (!report.settled && record.runtime !== undefined) {
    void record.runtime.retired().then(final => {
      if (final.complete && plugins.records.get(id) === record) {plugins.records.delete(id)}
      return final
    }, () => {})
  }
  if (report.complete && plugins.records.get(id) === record) {
    plugins.records.delete(id)
  }
  if (record.abandoned.size === 0) {
    return report
  }
  return Object.freeze({ complete: false, settled: false, debts: Object.freeze([...report.debts, ...record.abandoned]) })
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

/** Native finalization joins actual resource owners; public stop remains a bounded observer. */
export async function shutdown<Ports>(plugins: Plugins<Ports>): Promise<readonly StopDebt[]> {
  plugins.phase = "closing"
  const stops = [...plugins.records]
    .map(async ([id, record]): Promise<StopDebt> => {
      const [area = "", plugin = ""] = id.split("\u0000")
      const observed = stopRecord(plugins, id, record).then((): readonly unknown[] => [], (error: unknown) => [error])
      // stopRecord synchronously initiates this exact runtime/instance close. A cached
      // bounded report cannot release the provider scopes borrowed by its actual work.
      const terminal = record.runtime === undefined ? record.owner.close() : record.runtime.retired()
      const debts = await Promise.all([observed, terminal]).then(
        ([errors, report]) => [...errors, ...report.debts],
        (error: unknown) => [error],
      )
      return { key: { area, plugin }, debts }
    })
  const stopped = await Promise.all(stops)
  plugins.phase = "closed"
  return stopped.filter(({ debts }) => debts.length > 0)
}
