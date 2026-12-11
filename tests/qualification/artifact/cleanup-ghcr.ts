import assert from "node:assert/strict";
import { cleanupGhcrFixture } from "./ghcr-registry.ts";

const runId = process.env.EF_GHCR_CLEANUP_RUN_ID;
const runAttempt = process.env.EF_GHCR_CLEANUP_RUN_ATTEMPT;
assert.ok(runId && runAttempt, "Cleanup requires the explicit originating run and attempt");
for (const nodeMajor of ["24", "26"] as const) {
  const result = await cleanupGhcrFixture({ runId, runAttempt, nodeMajor });
  console.log(JSON.stringify({ ...result, runId, runAttempt, nodeMajor }));
}
