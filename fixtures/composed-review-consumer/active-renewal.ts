import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { assertPhysicalClose, candidateFor, closeOwner, openAggregateOwner, start, useful, withAggregateContext,
  type AggregateOwner, type AggregateReviewInputs } from "./aggregate-context.js";
import type { ReviewCheckpoint } from "./contracts.js";
import { createNativeReviewBudget } from "./native-resource.js";

/** No active checkpoint may be inferred from settled-but-incomplete native cleanup. */
export async function persistActiveReviewCheckpoint(path: string, owner: AggregateOwner) {
  const snapshot = owner.runtime.inspect();
  if (!snapshot.closed || !snapshot.ownershipReleased) {
    return { status: "refused" as const, reason: "retained-native-ownership" as const };
  }
  await assertPhysicalClose(owner);
  const checkpoint = owner.host.checkpoint();
  assert.equal(checkpoint.enabled, true);
  const bytes = JSON.stringify({ ...checkpoint, drained: true });
  assert.ok(Buffer.byteLength(bytes) < 64 * 1024);
  await writeFile(path, bytes, { flag: "wx" });
  return { status: "persisted" as const, profile: "orderly-active-host-checkpoint" as const,
    retainedReceipts: checkpoint.receipts.length };
}

/** A separate process restores exactly the outer Host's known finite history. */
export async function observeActiveReviewRestart(input: AggregateReviewInputs & { readonly expected: ReviewCheckpoint }) {
  const original = await readFile(input.activeCheckpointPath);
  assert.ok(original.byteLength < 64 * 1024);
  const restored: unknown = JSON.parse(original.toString("utf8"));
  assert.equal(input.expected.enabled, true);
  assert.deepEqual(restored, { ...input.expected, drained: true });
  const checkpoint = restored as ReviewCheckpoint;
  return withAggregateContext(input, async context => {
    const selected = candidateFor(context.captured.initial, "repeat-16", 20);
    const successor = candidateFor(context.captured.replacement, "renewal-17", 21);
    assert.deepEqual(selected.description, checkpoint.current);
    const budget = createNativeReviewBudget(2);
    const owner = await openAggregateOwner(context, { domainId: checkpoint.domainId, candidates: [selected, successor],
      budget, restored: checkpoint, receiptCapacity: 20,
      limits: { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 } });
    assert.deepEqual(owner.host.checkpoint(), input.expected);
    assert.equal(owner.runtime.inspect().attempts.length, 0);
    assert.equal(owner.environment.records.length, 1);
    assert.ok(owner.environment.records[0]!.file.fd >= 0);
    assert.deepEqual(context.witness, { evaluations: 1, effects: 0 });
    useful(await owner.runtime.invoke({ title: "x".repeat(90), publish: true }), selected.description.generationId, 20);
    assert.deepEqual(owner.host.writes, [], "An enabled restored selection does not restore the former process's grant");
    owner.host.setGrant(true);
    useful(await owner.runtime.invoke({ title: "x".repeat(90), publish: true }), selected.description.generationId, 20, true);
    assert.deepEqual(owner.host.writes, ["Title length 90 exceeds 20"]);

    const receipt = checkpoint.receipts[0];
    assert.ok(receipt && receipt.status === "committed");
    const found = await owner.host.authority.lookup(receipt.request);
    assert.equal(found.status, "known");
    if (found.status !== "known") throw new Error("active-original-receipt-lost");
    const before = { ...context.witness };
    assert.equal(await owner.host.authority.publish(receipt.request), found.receipt);
    assert.deepEqual(found.receipt, receipt);
    assert.deepEqual(owner.host.checkpoint(), input.expected);
    assert.deepEqual(context.witness, before);
    assert.equal(owner.runtime.inspect().attempts.length, 0);
    assert.equal(owner.environment.records.length, 1);

    assert.equal((await start(owner, successor, "renewed-after-process-exit").completion).publication.status, "committed");
    useful(await owner.runtime.invoke({ title: "x".repeat(90), publish: true }), successor.description.generationId, 21, true);
    assert.equal(owner.runtime.inspect().attempts.length, 1);
    assert.deepEqual(owner.host.checkpoint().receipts.slice(0, 16), input.expected.receipts);
    assert.equal(owner.host.checkpoint().receipts.length, 17);
    owner.host.setGrant(false);
    await closeOwner(owner);
    assert.deepEqual(context.witness, { evaluations: 2, effects: 2 });
    assert.deepEqual(budget.observed, { held: 0, peak: 2, opened: 2, closed: 2, refused: 0, openFailures: 0 });
    assert.deepEqual(await readFile(input.activeCheckpointPath), original);
    return { profile: "orderly-active-fresh-process-renewal", restoredGeneration: "repeat-16", restoredReceipts: 16,
      initialAttemptHistory: 0, newAttemptHistory: 1, finalReceipts: 17, originalReceiptReplayed: true,
      grantRestored: false, explicitGrantApplied: true, checkpointUnchanged: true,
      evaluations: context.witness.evaluations, effects: context.witness.effects, filesOpened: 2, filesClosed: 2,
      userDataPreserved: true };
  });
}
