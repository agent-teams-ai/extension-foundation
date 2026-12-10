import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createEngine, type EngineInput } from "./engine.ts";

const wasm = Uint8Array.from(await readFile("/tmp/c6a-resolver-target-f1a/wasm32-unknown-unknown/release/c6a_pubgrub_wasm_spike.wasm"));
const engine = await createEngine(wasm);
const input: EngineInput = { roots: [{ package: "A", ranks: [1, 2] }, { package: "B", ranks: [1] }],
  packages: [
    { name: "A", candidates: [{ rank: 1, dependencies: [{ package: "D", ranks: [1] }] }, { rank: 2, dependencies: [{ package: "D", ranks: [2] }] }] },
    { name: "B", candidates: [{ rank: 1, dependencies: [{ package: "D", ranks: [1] }] }] },
    { name: "D", candidates: [{ rank: 1, dependencies: [] }, { rank: 2, dependencies: [] }] },
  ], max_turns: 100, max_diagnostics: 256 };
const solved = engine.solve(input);
assert.equal(solved.status, "solved");
if (solved.status === "solved") { assert.deepEqual(solved.selected, { A: 1, B: 1, D: 1 }); }
const failed = engine.solve({ ...input, roots: [{ package: "A", ranks: [2] }, { package: "B", ranks: [1] }] });
assert.equal(failed.status, "unsatisfiable");
if (failed.status === "unsatisfiable") { assert.ok(failed.diagnostics.some(row => row.kind === "dependency" && row.package === "A" && row.dependency === "D")); }
const stopped = engine.solve({ ...input, max_turns: 0 });
assert.equal(stopped.status, "budget-exhausted");
const result = { engine: "pubgrub 0.4.0 at 65355b4a1192c5a0fadb81f301e6dea713ae78d8", wasmBytes: wasm.byteLength,
  actualWasmCalls: engine.calls(), memoryBytes: engine.memoryBytes(), solved, failed, stopped };
await mkdir("results", { recursive: true });
await writeFile("results/smoke.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
