import { readFile, writeFile } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import { cpus, platform, arch } from "node:os";
import { measure } from "./measurements.ts";
import { observePlanner, type PlannerApi } from "./observed-planner.ts";

export async function runNode(api: PlannerApi,
  wasm: URL, loadHidden: () => Promise<unknown>): Promise<void> {
const bytes = Uint8Array.from(await readFile(wasm));
const started = performance.now(); const engine = await observePlanner(api, bytes); const firstInitializationMs = performance.now() - started;
const measured = measure(engine, engine.planner.plan);

/** Native Worker custody is the specialized existing owner; no command-process runner can own its thread. */
async function workerCase(mode: "complete" | "stop") {
  const shared = new SharedArrayBuffer(4); const marker = new Int32Array(shared);
  const worker = new Worker(new URL("./worker-bootstrap.js", import.meta.url), { workerData: { mode, shared } });
  let originalResult: unknown; let accepting = true; let accepted = 0; let discarded = 0;
  const entered = Promise.withResolvers<void>(); const captured = Promise.withResolvers<unknown>();
  void captured.promise.catch(() => undefined); // The stop case awaits native closure instead of a result.
  let workerFailure: Error | undefined;
  worker.on("error", cause => { workerFailure = cause; entered.reject(cause); captured.reject(cause); });
  worker.on("message", (message: unknown) => {
    if (typeof message !== "object" || message === null || !("kind" in message)) { return; }
    if (message.kind === "entered-engine") { entered.resolve(); }
    if (message.kind === "result" && "result" in message) { originalResult = message.result; captured.resolve(message.result); }
  });
  const consume = (result: unknown): void => {
    if (!accepting) { discarded += 1; return; }
    if (typeof result !== "object" || result === null || !("status" in result) || result.status !== "planned") {
      throw new Error("worker-positive-result-invalid");
    }
    accepted += 1;
  };
  // Handwritten finite harness deadline; the reusable planner contains no supervisor or pool.
  const alarm = setTimeout(() => { entered.reject(new Error("worker-entry-timeout")); captured.reject(new Error("worker-result-timeout")); }, 30_000);
  alarm.unref();
  try {
    await entered.promise;
    if (mode === "complete") {
      const delivered = await captured.promise; consume(delivered);
      // Hold an actual completed reply across closure of its receiving owner.
      accepting = false; consume(delivered);
      if (accepted !== 1 || discarded !== 1 || Atomics.load(marker, 0) !== 2) { throw new Error("late-result-not-discarded"); }
      return { actualResultAccepted: accepted, originalReplyDiscardedAfterClose: discarded, marker: 2 };
    }
    const enteredAt = performance.now();
    await new Promise<void>(resolve => { setTimeout(resolve, 1); });
    if (Atomics.load(marker, 0) !== 1) { throw new Error("engine-finished-before-stop-witness"); }
    accepting = false;
    const exitCode = await worker.terminate();
    if (workerFailure !== undefined) { throw workerFailure; }
    if (exitCode !== 1 || Atomics.load(marker, 0) !== 1 || originalResult !== undefined || accepted !== 0) {
      throw new Error("worker-stop-did-not-stop-actual-engine");
    }
    return { declaredDeadlineMs: 1, observedStopMs: performance.now() - enteredAt, exitCode, engineEntered: true,
      engineReturned: false, resultAccepted: accepted, marker: Atomics.load(marker, 0) };
  } finally { clearTimeout(alarm); accepting = false; await worker.terminate(); }
}

const workerPositive = await workerCase("complete"); const workerStop = await workerCase("stop");
let privateExportRejected = false;
try { await loadHidden(); }
catch (cause) { privateExportRejected = typeof cause === "object" && cause !== null && "code" in cause && cause.code === "ERR_PACKAGE_PATH_NOT_EXPORTED"; }
if (!privateExportRejected) { throw new Error("private-export-not-rejected"); }
const result = { node: process.version, platform: platform(), architecture: arch(), cpu: cpus()[0]?.model, firstInitializationMs,
  ...measured, workerPositive, workerStop, privateExportRejected, memory: process.memoryUsage() };
await writeFile("packed-node.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ cases: measured.rows.length, actualWasmCalls: measured.actualWasmCalls, firstInitializationMs,
  conflict: measured.conflict, workerPositive, workerStop, privateExportRejected }, null, 2));
}
