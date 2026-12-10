import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createEngine } from "./engine.ts";
import { runCorpus, benchmarkInput } from "./corpus.ts";
import { plan } from "./planner.ts";

const bytes = Uint8Array.from(await readFile("/tmp/c6a-resolver-target-f1a/wasm32-unknown-unknown/release/c6a_pubgrub_wasm_spike.wasm"));
const started = performance.now(); const engine = await createEngine(bytes); const initializationMs = performance.now() - started;
const rows = runCorpus(engine, plan);
const benchmarks = [];
for (const count of [10, 100, 1000] as const) {
  const input = benchmarkInput(count); const durations = []; const turns = [];
  for (let repetition = 0; repetition < 5; repetition += 1) {
    const before = performance.now(); const result = plan(input, engine); durations.push(performance.now() - before);
    if (result.status !== "planned") { throw new Error("benchmark-refused:" + result.reason); }
    turns.push(result.turns);
  }
  benchmarks.push({ count, repetitions: 5, durationsMs: durations, maxMs: Math.max(...durations), turns, wasmMemoryBytes: engine.memoryBytes() });
}
const result = { node: process.version, initializationMs, actualWasmCalls: engine.calls(), rows, benchmarks };
await mkdir("results", { recursive: true }); await writeFile("results/node-corpus.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({ cases: rows.length, actualWasmCalls: engine.calls(), initializationMs, benchmarks }, null, 2));
