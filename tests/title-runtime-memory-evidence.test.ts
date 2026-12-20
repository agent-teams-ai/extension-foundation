import assert from "node:assert/strict";
import { test } from "node:test";
import { requireContainerOom } from "./qualification/artifact/title-runtime-memory-evidence.ts";

test("memory evidence requires attributed daemon OOM lifecycle, not signal/init flag", () => {
  const start = "2026-12-20T14:32:18.596964636Z", end = "2026-12-20T14:32:18.656047847Z";
  const id = "a".repeat(64);
  const epoch = BigInt(Date.parse("2026-12-20T14:32:18Z")) * 1000000n;
  const event = (action: string, time: bigint, exitCode = "") => ({containerId: id, type: "container", action, timeNano: String(epoch + time), exitCode});
  // Daemon OOM notification can arrive after the kernel exit timestamp.
  const trace = [event("start", 597000000n), event("oom", 657000000n), event("die", 658000000n, "137")];
  requireContainerOom(trace, id, start, end);
  assert.throws(() => requireContainerOom(trace.filter(e => e.action !== "oom"), id, start, end));
  assert.throws(() => requireContainerOom(trace.map(e => ({...e, containerId: "b".repeat(64)})), id, start, end));
  assert.throws(() => requireContainerOom([trace[0]!, event("oom", 658000001n), trace[2]!], id, start, end));
  assert.throws(() => requireContainerOom([...trace, trace[0]!], id, start, end));
  assert.throws(() => requireContainerOom([trace[0]!, trace[1]!, event("die", 658000000n, "0")], id, start, end));
});
