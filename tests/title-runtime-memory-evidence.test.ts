import assert from "node:assert/strict";
import { test } from "node:test";
import { readLocalMemoryObservation, requireLocalMemoryOutcome } from "./qualification/artifact/title-runtime-memory-evidence.ts";

const counters = (max: number, oom: number, kill: number) => `low 0\nhigh 0\nmax ${max}\noom ${oom}\noom_kill ${kill}\noom_group_kill 0\n`;
const observed = (after = counters(35, 1, 1), output = "", exit = 137, limit = 6291456) =>
  `CGROUP\n0::/\nMAX\n${limit}\nBEFORE\n${counters(0, 0, 0)}CHILD\n${output}AFTER\n${after}RESULT\n${exit}\n`;

test("memory refusal requires local kernel limit, OOM and kill deltas", () => {
  const evidence = readLocalMemoryObservation(observed());
  requireLocalMemoryOutcome(evidence, 6291456, 137, "oom");
  const reclaimedBeforeAllocation = {...evidence, before: countersRecord(5, 0, 0)};
  requireLocalMemoryOutcome(reclaimedBeforeAllocation, 6291456, 137, "oom");
  assert.throws(() => requireLocalMemoryOutcome({...reclaimedBeforeAllocation, after: countersRecord(5, 1, 1)}, 6291456, 137, "oom"));
  for (const after of [counters(0, 0, 0), counters(35, 0, 1), counters(35, 1, 0), counters(0, 1, 1)]) {
    assert.throws(() => requireLocalMemoryOutcome(readLocalMemoryObservation(observed(after)), 6291456, 137, "oom"));
  }
  assert.throws(() => requireLocalMemoryOutcome({...evidence, cgroup: "0::/foreign"}, 6291456, 137, "oom"));
  assert.throws(() => requireLocalMemoryOutcome(evidence, 134217728, 137, "oom"));
  assert.throws(() => requireLocalMemoryOutcome(evidence, 6291456, 124, "oom"));
  assert.throws(() => requireLocalMemoryOutcome({...evidence, before: countersRecord(35, 1, 1)}, 6291456, 137, "oom"));
});
function countersRecord(max: number, oom: number, kill: number) {
  return {max: String(max), oom: String(oom), oom_kill: String(kill)};
}

test("same allocation positive requires successful output and no memory faults", () => {
  const stdout = observed(counters(0, 0, 0), "ALLOCATED_16MIB\n", 0, 134217728);
  requireLocalMemoryOutcome(readLocalMemoryObservation(stdout), 134217728, 0, "allocated");
  assert.throws(() => requireLocalMemoryOutcome(readLocalMemoryObservation(stdout.replace("oom 0\noom_kill 0\noom_group_kill 0\nRESULT", "oom 1\noom_kill 0\noom_group_kill 0\nRESULT")), 134217728, 0, "allocated"));
});

test("incomplete, duplicate or missing counters fail closed", () => {
  assert.throws(() => readLocalMemoryObservation(observed().replace(/AFTER[\s\S]*/u, "")));
  assert.throws(() => readLocalMemoryObservation(observed().replace("max 35\n", "max 35\nmax 36\n")));
  assert.throws(() => readLocalMemoryObservation(observed().replace("oom_kill 1\n", "")));
});
