import type { CleanupReport } from "../features/running/contracts/report.ts"

/** Observe the existing owners; a bounded refusal never transfers their custody. */
export function hostCloser(ports: {
  readonly stopAdmission: () => void
  readonly connections: () => Promise<void>
  readonly commands: () => Promise<CleanupReport>
  readonly dispose: () => Promise<void>
}) {
  let flight: Promise<CleanupReport> | undefined
  let finished: CleanupReport | undefined
  const observe = async (): Promise<CleanupReport> => {
    let connectionDebt = false
    try { await ports.connections() } catch { connectionDebt = true }
    let report: CleanupReport
    try { report = await ports.commands() } catch { report = { complete: false, settled: false, debts: [{ kind: "commands-cleanup-failed" }] } }
    const combined = { complete: report.complete && !connectionDebt, settled: report.settled && !connectionDebt,
      debts: [...report.debts, ...(connectionDebt ? [{ kind: "connections-cleanup-pending" }] : [])] }
    if (combined.settled) { await ports.dispose(); finished = combined }
    return combined
  }
  return (): Promise<CleanupReport> => {
    ports.stopAdmission()
    if (finished !== undefined) {return Promise.resolve(finished)}
    flight ??= observe().finally(() => { flight = undefined })
    return flight
  }
}
