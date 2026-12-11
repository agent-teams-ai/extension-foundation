import assert from "node:assert/strict";
import { cleanupGhcrFixture } from "./ghcr-package.ts";

const runId = process.env.EF_GHCR_CLEANUP_RUN_ID;
const runAttempt = process.env.EF_GHCR_CLEANUP_RUN_ATTEMPT;
assert.ok(runId && runAttempt, "Cleanup requires the explicit originating run and attempt");
const errors: unknown[] = [];
for (const nodeMajor of ["24", "26"] as const) {
  try {
    const result = await cleanupGhcrFixture({ runId, runAttempt, nodeMajor });
    console.log(JSON.stringify({ ...result, runId, runAttempt, nodeMajor }));
  } catch (error) {
    errors.push(new Error("GHCR fixture cleanup failed for Node " + nodeMajor, { cause: error }));
  }
}
if (errors.length > 0) throw new AggregateError(errors, "One or more GHCR fixture cleanups failed");
