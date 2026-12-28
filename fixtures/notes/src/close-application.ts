import type { CleanupReport } from "@extension-foundation/host";

/** Database custody follows actual settlement, never a rejected/bounded observer. */
export function applicationCloser(options: {
  readonly before: () => Promise<CleanupReport>;
  readonly host: () => Promise<CleanupReport>;
  readonly database: () => Promise<void>;
}) {
  let flight: Promise<CleanupReport> | undefined;
  let disposed = false;
  const observe = async (): Promise<CleanupReport> => {
    const beforeFlight = options.before();
    const hostFlight = options.host();
    try { await beforeFlight; } catch { /* The second snapshot below retains the debt. */ }
    const report = await hostFlight;
    let before: CleanupReport;
    try { before = await options.before(); } catch { before = { complete: false, settled: false, debts: [{ kind: "connection-cleanup-failed" }] }; }
    const result = { complete: report.complete && before.complete, settled: report.settled && before.settled, debts: [...report.debts, ...before.debts] };
    if (result.settled && !disposed) { await options.database(); disposed = true; }
    return result;
  };
  return (): Promise<CleanupReport> => {
    flight ??= observe().finally(() => { flight = undefined; });
    return flight;
  };
}
