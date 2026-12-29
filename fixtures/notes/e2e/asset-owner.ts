import { pluginResourceLimit } from "@extension-foundation/host";
import type { AssetDelivery, AssetLease, PluginFiles } from "@extension-foundation/host";

/** Explicit TEST accounting for application-owned payload and encoded writer copies.
 * SQLite native memory, GC timing, socket/OS buffering and RSS are outside this accounting.
 */
export function testAssetOwner(options: {
  readonly files: Pick<PluginFiles, "read">;
  readonly maxBytes: number;
  readonly maxReads: number;
  /** Additional caller-accounted transport copy capacity for one encoded frame. */
  readonly writerFrameBytes: number;
  /** TEST-only: hold two verified reads from distinct attachments, with a bounded wait. */
  readonly controlledOverlap?: boolean;
}) {
  const { files, maxBytes, maxReads, writerFrameBytes } = options;
  for (const value of [maxBytes, maxReads, writerFrameBytes]) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError("invalid TEST asset budget");
  }
  let used = 0;
  let active = 0;
  let overlap: "waiting" | "complete" | "failed" = options.controlledOverlap === true ? "waiting" : "complete";
  const waiting = new Map<number, { resolve: () => void; reject: (error: Error) => void; detach: () => void }>();
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const failOverlap = (): void => {
    if (overlap !== "waiting") return;
    overlap = "failed";
    if (deadline !== undefined) clearTimeout(deadline);
    for (const waiter of waiting.values()) { waiter.detach(); waiter.reject(new Error("TEST controlled overlap unavailable")); }
    waiting.clear();
  };
  const awaitOverlap = (connection: number | undefined, signal: AbortSignal): Promise<void> => {
    if (overlap === "complete") return Promise.resolve();
    if (overlap === "failed" || connection === undefined || !Number.isSafeInteger(connection) || signal.aborted || waiting.has(connection)) {
      failOverlap(); return Promise.reject(new Error("TEST controlled overlap unavailable"));
    }
    return new Promise<void>((resolve, reject) => {
      const abort = (): void => { failOverlap(); };
      signal.addEventListener("abort", abort, { once: true });
      waiting.set(connection, { resolve, reject, detach: () => signal.removeEventListener("abort", abort) });
      if (deadline === undefined) deadline = setTimeout(failOverlap, 30_000);
      if (signal.aborted) { failOverlap(); return; }
      if (waiting.size === 2) {
        overlap = "complete";
        clearTimeout(deadline);
        for (const waiter of waiting.values()) { waiter.detach(); waiter.resolve(); }
        waiting.clear();
      }
    });
  };
  const acquire = (connection: number | undefined) => (size: number, maxFrame: number): AssetLease | undefined => {
    if (!Number.isSafeInteger(size) || size < 0 || size > pluginResourceLimit ||
        !Number.isSafeInteger(maxFrame) || maxFrame <= 0 || writerFrameBytes < maxFrame) return undefined;
    // One SQLite-driver Buffer and one detached payload; base64 and JSON strings
    // each reserve two bytes per maximum encoded byte, plus the caller's writer copy.
    const weight = 2 * size + 4 * maxFrame + writerFrameBytes;
    if (!Number.isSafeInteger(weight) || weight > maxBytes - used || active >= maxReads) return undefined;
    used += weight; active += 1;
    const acquiredActive = active, acquiredHeld = used;
    let closed = false;
    let started = false;
    let controlledRead = false, controlledReleased = false;
    let observed: { packageDigest: string; fileDigest: string; size: number; bytes: number } | undefined;
    let flight: Promise<void> | undefined;
    let closing: Promise<void> | undefined;
    return {
      read: (file, signal) => {
        if (closed || started || file.size !== size) return Promise.reject(new Error("TEST asset lease unavailable"));
        started = true;
        const request = { ...file };
        const pending = Promise.resolve().then(() => files.read(request, signal)).then(async value => {
          observed = { packageDigest: request.packageDigest, fileDigest: request.fileDigest, size, bytes: value.byteLength };
          if (closed) { failOverlap(); throw new Error("TEST asset lease unavailable"); }
          controlledRead = options.controlledOverlap === true && overlap === "waiting";
          await awaitOverlap(connection, signal);
          controlledReleased = controlledRead;
          return value;
        }).catch(error => { failOverlap(); throw error; });
        flight = pending.then(() => {}, () => {});
        return pending;
      },
      close: () => {
        if (closing !== undefined) return closing;
        closed = true;
        failOverlap();
        closing = (async () => {
          await flight;
          flight = undefined;
          used -= weight; active -= 1;
          if (observed !== undefined) process.stderr.write(`notes-i8b-read ${JSON.stringify({ ...observed, connection, controlledRead, controlledReleased, reserved: weight, acquiredActive, acquiredHeld, active, held: used })}\n`);
        })();
        return closing;
      },
    };
  };
  return {
    /** Transport owns retirement and must supply a real positive signal, or never signal. */
    forAttachment: (onRetired: AssetDelivery["onRetired"], connection?: number): Pick<AssetDelivery, "acquire" | "onRetired"> =>
      ({ acquire: acquire(connection), onRetired }),
    usage: () => ({ active, bytes: used }),
  };
}
