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
}) {
  const { files, maxBytes, maxReads, writerFrameBytes } = options;
  for (const value of [maxBytes, maxReads, writerFrameBytes]) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError("invalid TEST asset budget");
  }
  let used = 0;
  let active = 0;
  const acquire = (size: number, maxFrame: number): AssetLease | undefined => {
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
    let observed: { packageDigest: string; fileDigest: string; size: number; bytes: number } | undefined;
    let flight: Promise<void> | undefined;
    let closing: Promise<void> | undefined;
    return {
      read: (file, signal) => {
        if (closed || started || file.size !== size) return Promise.reject(new Error("TEST asset lease unavailable"));
        started = true;
        const request = { ...file };
        const pending = Promise.resolve().then(() => files.read(request, signal)).then(value => {
          observed = { packageDigest: request.packageDigest, fileDigest: request.fileDigest, size, bytes: value.byteLength };
          return value;
        });
        flight = pending.then(() => {}, () => {});
        return pending;
      },
      close: () => {
        if (closing !== undefined) return closing;
        closed = true;
        closing = (async () => {
          await flight;
          flight = undefined;
          used -= weight; active -= 1;
          if (observed !== undefined) process.stderr.write(`notes-i8b-read ${JSON.stringify({ ...observed, reserved: weight, acquiredActive, acquiredHeld, active, held: used })}\n`);
        })();
        return closing;
      },
    };
  };
  return {
    /** Transport owns retirement and must supply a real positive signal, or never signal. */
    forAttachment: (onRetired: AssetDelivery["onRetired"]): Pick<AssetDelivery, "acquire" | "onRetired"> =>
      ({ acquire, onRetired }),
    usage: () => ({ active, bytes: used }),
  };
}
