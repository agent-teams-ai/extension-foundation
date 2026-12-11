import { measure } from "./measurements.ts";
import { observePlanner, type PlannerApi } from "./observed-planner.ts";

declare global { interface Window { __c6aResult?: unknown; __c6aError?: string } }

async function workerCase(mode: "complete" | "stop") {
  const shared = new SharedArrayBuffer(4); const marker = new Int32Array(shared);
  const worker = new Worker("/worker.js", { type: "module" });
  const entered = Promise.withResolvers<void>(); const captured = Promise.withResolvers<unknown>();
  void captured.promise.catch(() => undefined); // The stop case awaits native closure instead of a result.
  let workerFailure: Error | undefined;
  let originalResult: unknown; let accepting = true; let accepted = 0; let discarded = 0;
  worker.addEventListener("message", (event: MessageEvent<unknown>) => {
    const message = event.data;
    if (typeof message !== "object" || message === null || !("kind" in message)) { return; }
    if (message.kind === "entered-engine") { entered.resolve(); }
    if (message.kind === "result" && "result" in message) { originalResult = message.result; captured.resolve(message.result); }
    if (message.kind === "error") { const cause = new Error(JSON.stringify(message)); workerFailure = cause; entered.reject(cause); captured.reject(cause); }
  });
  worker.addEventListener("error", event => { const cause = new Error(event.message); workerFailure = cause; entered.reject(cause); captured.reject(cause); });
  const consume = (result: unknown) => {
    if (!accepting) { discarded += 1; return; }
    if (typeof result !== "object" || result === null || !("status" in result) || result.status !== "planned") { throw new Error("worker-positive-result-invalid"); }
    accepted += 1;
  };
  const alarm = setTimeout(() => { entered.reject(new Error("worker-entry-timeout")); captured.reject(new Error("worker-result-timeout")); }, 30_000);
  worker.postMessage({ mode, shared });
  try {
    await entered.promise;
    if (mode === "complete") {
      const delivered = await captured.promise; consume(delivered); accepting = false; consume(delivered);
      if (accepted !== 1 || discarded !== 1 || Atomics.load(marker, 0) !== 2) { throw new Error("late-result-not-discarded"); }
      return { actualResultAccepted: accepted, originalReplyDiscardedAfterClose: discarded, marker: 2 };
    }
    const enteredAt = performance.now(); await new Promise<void>(resolve => { setTimeout(resolve, 1); });
    if (Atomics.load(marker, 0) !== 1) { throw new Error("engine-finished-before-stop-witness"); }
    accepting = false; worker.terminate();
    await new Promise<void>(resolve => { setTimeout(resolve, 0); });
    if (workerFailure !== undefined) { throw workerFailure; }
    if (Atomics.load(marker, 0) !== 1 || originalResult !== undefined || accepted !== 0) { throw new Error("worker-stop-did-not-stop-actual-engine"); }
    return { declaredDeadlineMs: 1, observedRequestMs: performance.now() - enteredAt, engineEntered: true, engineReturned: false,
      resultAccepted: accepted, marker: Atomics.load(marker, 0) };
  } finally { clearTimeout(alarm); accepting = false; worker.terminate(); }
}

export async function runBrowser(api: PlannerApi): Promise<void> {
try {
  const response = await fetch("/solver.wasm"); const buffer: ArrayBuffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const started = performance.now(); const engine = await observePlanner(api, bytes); const firstInitializationMs = performance.now() - started;
  const measured = measure(engine, engine.planner.plan);
  const workerPositive = await workerCase("complete"); const workerStop = await workerCase("stop");
  window.__c6aResult = { firstInitializationMs, ...measured, workerPositive, workerStop, userAgent: navigator.userAgent };
} catch (cause) { window.__c6aError = cause instanceof Error ? cause.stack ?? cause.message : String(cause); }
}
