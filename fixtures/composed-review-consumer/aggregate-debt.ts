import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { persistActiveReviewCheckpoint } from "./active-renewal.js";
import { candidateFor, closeOwner, openAggregateOwner, start, useful, type AggregateContext } from "./aggregate-context.js";
import { createNativeReviewBudget } from "./native-resource.js";

export async function observeRetainedCleanupDebt(context: AggregateContext) {
  const budget = createNativeReviewBudget(3);
  const a = candidateFor(context.captured.initial, "debt-left-A");
  const b = candidateFor(context.captured.replacement, "debt-left-B");
  const c = candidateFor(context.captured.initial, "debt-right-A");
  const d = candidateFor(context.captured.replacement, "debt-right-B");
  const left = await openAggregateOwner(context, { domainId: "fixture/debt-left", candidates: [a, b], budget,
    beforeNativeClose: async record => {
      if (record.generationId === a.description.generationId) throw new Error("deliberate-native-close-refusal");
    } });
  const right = await openAggregateOwner(context, { domainId: "fixture/debt-right", candidates: [c, d], budget });
  const update = start(left, b);
  const original = await update.completion;
  assert.equal(original.publication.status, "committed");
  const cleanup = original.predecessorLifetime?.cleanup.original;
  assert.ok(cleanup && cleanup.status === "settled");
  assert.equal(cleanup.report.complete, false);
  assert.equal(cleanup.report.settled, true);
  assert.equal(cleanup.report.debts.length, 1);
  const retained = left.environment.records[0];
  assert.ok(retained && retained.file.fd >= 0 && retained.releases === 0 && retained.closeAttempts === 1);
  await retained.file.stat();
  const bytes = Buffer.alloc(Buffer.byteLength(a.description.generationId));
  await retained.file.read(bytes, 0, bytes.length, 0);
  assert.equal(bytes.toString("utf8"), a.description.generationId, "The same failed-cleanup descriptor remains physically readable");
  assert.equal(budget.observed.held, 3);
  const before = context.witness.evaluations;
  const refused = await start(right, d).completion;
  assert.equal(refused.preparation.status, "failed");
  assert.equal(refused.publication.status, "not-requested");
  assert.equal(context.witness.evaluations, before);
  assert.equal(right.environment.records.length, 1);
  assert.equal(budget.observed.refused, 1);
  useful(await left.runtime.invoke({ title: "x".repeat(90) }), b.description.generationId, 5);

  const retried = await update.retryCleanup();
  assert.equal(await update.completion, original, "Retry observation cannot rewrite the original completion");
  assert.equal(retained.closeAttempts, 1, "An already closed Effect Scope cannot invent another physical native close");
  assert.equal(retained.releases, 0);
  const latest = retried.predecessorLifetime?.cleanup.latest;
  assert.ok(latest && latest.status === "settled" && latest.report.complete === false);
  assert.ok(retained.file.fd >= 0);
  assert.equal(budget.observed.held, 3);
  assert.equal((await left.runtime.close()).complete, false);
  assert.equal(left.runtime.inspect().ownershipReleased, false);
  const checkpointPath = join(context.directory, "refused-debt-checkpoint.json");
  assert.deepEqual(await persistActiveReviewCheckpoint(checkpointPath, left),
    { status: "refused", reason: "retained-native-ownership" });
  await assert.rejects(stat(checkpointPath), { code: "ENOENT" });
  await closeOwner(right);
  assert.deepEqual(budget.observed, { held: 1, peak: 3, opened: 3, closed: 2, refused: 1, openFailures: 0 });
  await retained.file.stat();
  // Emergency TEST teardown is a physical hygiene action, not a successful
  // Effect retry, released permit, original cleanup rewrite or renewal proof.
  await retained.file.close();
  assert.equal(retained.file.fd, -1);
  await assert.rejects(retained.file.stat(), { code: "EBADF" });
  assert.equal(retained.releases, 0);
  assert.equal(budget.observed.held, 1);
  assert.equal(left.runtime.inspect().ownershipReleased, false);
  assert.equal(await update.completion, original);
  return { capacity: 3, peakNative: 3, originalCleanup: "incomplete", descriptorReadableAfterFailure: true,
    occupiedAfterFailure: 3, refusedBeforeOpen: true, closeAttempts: retained.closeAttempts,
    retainedPermitsAfterOtherOwnersClose: 1, activeRenewal: "retained-native-ownership",
    emergencyPhysicalCloseOnly: true, originalCleanupUnchanged: true };
}
