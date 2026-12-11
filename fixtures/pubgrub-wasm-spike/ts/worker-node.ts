import { parentPort, workerData } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { observePlanner, type PlannerApi } from "./observed-planner.ts";
import { benchmarkInput, conflictInput } from "./corpus.ts";

export async function runWorker(api: PlannerApi, wasm: URL): Promise<void> {
const port = parentPort; const data: unknown = workerData;
if (port === null || typeof data !== "object" || data === null || !("shared" in data) || !(data.shared instanceof SharedArrayBuffer)
  || !("mode" in data) || (data.mode !== "complete" && data.mode !== "stop")) { throw new Error("invalid-private-worker-command"); }
const marker = new Int32Array(data.shared);
const bytes = Uint8Array.from(await readFile(wasm));
const observed = await observePlanner(api, bytes,
  () => { Atomics.store(marker, 0, 1); port.postMessage({ kind: "entered-engine" }); },
  () => { Atomics.store(marker, 0, 2); });
const result = observed.planner.plan(data.mode === "stop" ? conflictInput(11, 10) : benchmarkInput(10));
port.postMessage({ kind: "result", result });
}
