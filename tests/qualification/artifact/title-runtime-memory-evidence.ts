import assert from "node:assert/strict";

export interface ContainerOomEvent {
  readonly containerId: string;
  readonly type: string;
  readonly action: string;
  readonly timeNano: string;
  readonly exitCode: string;
}
// Trusted finite observer, not guest code. Shell builtins retain the local
// kernel counters while the allocation child exits, before Docker removes the
// cgroup. No privilege or cgroup write is needed.
export const memoryObserverScript = `printf 'CGROUP\\n'; while IFS= read -r line; do printf '%s\\n' "$line"; done < /proc/self/cgroup
printf 'MAX\\n'; while IFS= read -r line; do printf '%s\\n' "$line"; done < /sys/fs/cgroup/memory.max
printf 'BEFORE\\n'; while IFS= read -r line; do printf '%s\\n' "$line"; done < /sys/fs/cgroup/memory.events.local
printf 'CHILD\\n'; bash -c "$1"; result=$?
printf 'AFTER\\n'; while IFS= read -r line; do printf '%s\\n' "$line"; done < /sys/fs/cgroup/memory.events.local
printf 'RESULT\\n%s\\n' "$result"; exit "$result"`;

export interface LocalMemoryObservation {
  readonly cgroup: string;
  readonly limit: string;
  readonly before: Readonly<Record<string, string>>;
  readonly after: Readonly<Record<string, string>>;
  readonly childOutput: string;
  readonly childExit: number;
}
function counters(text: string): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const line of text.trim().split("\n")) {
    const match = /^([a-z_]+) (\d+)$/u.exec(line);
    assert.ok(match !== null && match[1] !== undefined && match[2] !== undefined, "Malformed kernel counter");
    assert.equal(result[match[1]], undefined, "Duplicate kernel counter");
    result[match[1]] = match[2];
  }
  for (const key of ["max", "oom", "oom_kill"]) assert.ok(result[key] !== undefined, `Missing kernel counter ${key}`);
  return result;
}
export function readLocalMemoryObservation(stdout: string): LocalMemoryObservation {
  const match = /^CGROUP\n([^\n]+)\nMAX\n(\d+)\nBEFORE\n([\s\S]*?)CHILD\n([\s\S]*?)AFTER\n([\s\S]*?)RESULT\n(\d+)\n$/u.exec(stdout);
  assert.ok(match !== null && match.length === 7, "Incomplete local kernel memory observation");
  const [, cgroup, limit, before, childOutput, after, exit] = match;
  assert.ok(cgroup !== undefined && limit !== undefined && before !== undefined && childOutput !== undefined && after !== undefined && exit !== undefined);
  return {cgroup, limit, before: counters(before), after: counters(after), childOutput, childExit: Number(exit)};
}
/** Mandatory local kernel evidence: signal137 or a daemon event alone is insufficient. */
export function requireLocalMemoryOutcome(observation: LocalMemoryObservation, expectedLimit: number, exitCode: number, outcome: "allocated" | "oom"): void {
  assert.equal(observation.cgroup, "0::/", "Require the container's private cgroup-v2 root");
  assert.equal(observation.limit, String(expectedLimit));
  assert.equal(observation.childExit, exitCode);
  for (const key of ["max", "oom", "oom_kill"]) {
    const before = observation.before[key], after = observation.after[key];
    assert.ok(before !== undefined && after !== undefined);
    // max also counts successful reclaim, so initialization may already have
    // raised it without an OOM. Prior OOM/kill events remain forbidden.
    if (key !== "max") assert.equal(BigInt(before), 0n, "Fresh owned cgroup must have no prior OOM or kill");
    if (outcome === "oom") assert.ok(BigInt(after) > BigInt(before), `Memory refusal requires increased local kernel ${key}`);
    else assert.equal(after, before, "Positive allocation must not cause a kernel memory fault");
  }
  assert.equal(exitCode, outcome === "oom" ? 137 : 0);
  assert.equal(observation.childOutput, outcome === "oom" ? "" : "ALLOCATED_16MIB\n");
}
