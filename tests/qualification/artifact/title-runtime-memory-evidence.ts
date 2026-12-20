import assert from "node:assert/strict";

export interface ContainerOomEvent {
  readonly containerId: string;
  readonly type: string;
  readonly action: string;
  readonly timeNano: string;
  readonly exitCode: string;
}
function nanoseconds(value: string): bigint {
  const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/u.exec(value);
  assert.ok(parts !== null && parts[1] !== undefined, "Invalid container lifetime timestamp");
  const milliseconds = Date.parse(parts[1] + "Z");
  assert.ok(Number.isSafeInteger(milliseconds));
  return BigInt(milliseconds) * 1000000n + BigInt((parts[2] ?? "").padEnd(9, "0"));
}
/** A signal exit or Docker's init-only OOM flag alone cannot establish child OOM. */
export function requireContainerOom(events: readonly ContainerOomEvent[], containerId: string, startedAt: string, finishedAt: string): void {
  const start = nanoseconds(startedAt), finish = nanoseconds(finishedAt);
  assert.ok(finish >= start);
  for (const event of events) {
    assert.equal(event.containerId, containerId, "Memory event belongs to another container");
    assert.equal(event.type, "container");
    assert.match(event.timeNano, /^\d+$/u);
  }
  const starts = events.filter(event => event.action === "start");
  const deaths = events.filter(event => event.action === "die");
  const ooms = events.filter(event => event.action === "oom");
  assert.equal(starts.length, 1, "Require the unique daemon start event");
  assert.equal(deaths.length, 1, "Require the unique daemon die event");
  assert.ok(ooms.length > 0, "Memory refusal requires an observed container OOM event");
  const opened = starts[0], closed = deaths[0];
  assert.ok(opened !== undefined && closed !== undefined);
  assert.equal(closed.exitCode, "137");
  const openedAt = BigInt(opened.timeNano), closedAt = BigInt(closed.timeNano);
  // Event timestamps denote daemon emission, not kernel process exit time.
  assert.ok(openedAt >= start && closedAt >= finish && closedAt >= openedAt);
  for (const event of ooms) {
    const time = BigInt(event.timeNano);
    assert.ok(time >= openedAt && time <= closedAt, "OOM event falls outside the unique daemon start/die interval");
  }
}
