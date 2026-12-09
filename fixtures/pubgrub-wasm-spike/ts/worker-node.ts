import { parentPort, workerData } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import type { Engine } from "./engine.ts";
import { benchmarkInput, conflictInput } from "./corpus.ts";

export async function runWorker(api: Pick<typeof import("./index.ts"), "createEngine" | "plan">, wasm: URL): Promise<void> {
const { createEngine, plan } = api;
const port = parentPort; const data: unknown = workerData;
if (port === null || typeof data !== "object" || data === null || !("shared" in data) || !(data.shared instanceof SharedArrayBuffer)
  || !("mode" in data) || (data.mode !== "complete" && data.mode !== "stop")) { throw new Error("invalid-private-worker-command"); }
const marker = new Int32Array(data.shared);
const bytes = Uint8Array.from(await readFile(wasm));
const engine = await createEngine(bytes);
const observed: Engine = { ...engine, solve: input => {
  Atomics.store(marker, 0, 1); port.postMessage({ kind: "entered-engine" });
  const result = engine.solve(input);
  Atomics.store(marker, 0, 2); return result;
} };
const result = plan(data.mode === "stop" ? conflictInput(11, 10) : benchmarkInput(10), observed);
port.postMessage({ kind: "result", result });
}
