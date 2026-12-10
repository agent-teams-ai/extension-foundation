import type { Engine } from "./engine.ts";
import { benchmarkInput, conflictInput } from "./corpus.ts";

export function attachWorker(api: Pick<typeof import("./index.ts"), "createEngine" | "plan">): void {
const { createEngine, plan } = api;
async function run(data: unknown): Promise<void> {
  if (typeof data !== "object" || data === null || !("shared" in data) || !(data.shared instanceof SharedArrayBuffer)
    || !("mode" in data) || (data.mode !== "complete" && data.mode !== "stop")) { throw new Error("invalid-private-worker-command"); }
  const marker = new Int32Array(data.shared);
  const response = await fetch("/solver.wasm"); const buffer: ArrayBuffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const engine = await createEngine(bytes);
  const observed: Engine = { ...engine, solve: input => {
    Atomics.store(marker, 0, 1); self.postMessage({ kind: "entered-engine" });
    const result = engine.solve(input);
    Atomics.store(marker, 0, 2); return result;
  } };
  const result = plan(data.mode === "stop" ? conflictInput(11, 10) : benchmarkInput(10), observed);
  self.postMessage({ kind: "result", result });
}
self.addEventListener("message", (event: MessageEvent<unknown>) => {
  void run(event.data).catch((cause: unknown) => { self.postMessage({ kind: "error", message: cause instanceof Error ? cause.message : String(cause) }); });
}, { once: true });
}
