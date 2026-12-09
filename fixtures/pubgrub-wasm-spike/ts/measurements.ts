import type { Engine } from "./engine.ts";
import type { PlannerInput, PlanResult } from "./model.ts";
import { benchmarkInput, conflictInput, runCorpus } from "./corpus.ts";

export function measure(engine: Engine, plan: (input: PlannerInput, engine: Engine) => PlanResult) {
  const rows = runCorpus(engine, plan);
  const benchmarks: object[] = [];
  for (const count of [10, 100, 1000] as const) {
    const request = benchmarkInput(count); const durations: number[] = []; const turns: number[] = [];
    for (let repetition = 0; repetition < 5; repetition += 1) {
      const before = performance.now(); const result = plan(request, engine); durations.push(performance.now() - before);
      if (result.status !== "planned") { throw new Error("benchmark-refused:" + result.reason); }
      turns.push(result.turns);
    }
    benchmarks.push({ candidates: count, repetitions: 5, durationsMs: durations, maxMs: Math.max(...durations), turns,
      wasmMemoryBytes: engine.memoryBytes() });
  }
  const before = performance.now(); const conflict = plan(conflictInput(5, 4), engine); const conflictMs = performance.now() - before;
  if (conflict.status !== "refused" || conflict.reason !== "unsatisfiable") { throw new Error("conflict-heavy-expected-unsatisfiable"); }
  return { rows, benchmarks, conflict: { candidates: 20, constraints: 80, durationMs: conflictMs, turns: conflict.turns,
    diagnosticCount: conflict.details.length, wasmMemoryBytes: engine.memoryBytes() }, actualWasmCalls: engine.calls() };
}
