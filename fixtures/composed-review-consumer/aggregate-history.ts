import assert from "node:assert/strict";
import { candidateFor, closeOwner, openAggregateOwner, start, useful, withAggregateContext,
  type AggregateContext, type AggregateReviewInputs } from "./aggregate-context.js";
import { persistActiveReviewCheckpoint } from "./active-renewal.js";
import { reviewConfiguration } from "./candidate.js";
import { createNativeReviewBudget } from "./native-resource.js";

export async function observeFailedAttemptHistory(context: AggregateContext) {
  const a = candidateFor(context.captured.initial, "history-A");
  const b = candidateFor(context.captured.incompatible, "history-refused-B");
  const c = candidateFor(context.captured.incompatible, "history-refused-C");
  const d = candidateFor(context.captured.replacement, "history-D");
  const budget = createNativeReviewBudget(2);
  const owner = await openAggregateOwner(context, { domainId: "fixture/failed-history", candidates: [a, b, c, d], budget,
    limits: { maxAttempts: 2, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 } });
  const evaluations = context.witness.evaluations;
  const originals = [];
  for (const candidate of [b, c]) {
    const attempt = start(owner, candidate);
    const completed = await attempt.completion;
    assert.deepEqual(completed.planning, { status: "refused", reason: "unsupported-required-revision" });
    assert.deepEqual(completed.preparation, { status: "not-started" });
    originals.push(attempt);
  }
  assert.equal(owner.runtime.inspect().attempts.length, 2);
  assert.deepEqual(owner.runtime.startUpdate({ attemptId: "history-overflow", candidate: d.description }),
    { status: "refused", reason: "attempt-capacity" });
  assert.equal(context.witness.evaluations, evaluations);
  assert.equal(owner.environment.records.length, 1);
  const replay = owner.runtime.startUpdate({ attemptId: b.description.generationId, candidate: b.description });
  assert.equal(replay.status, "replayed");
  assert.equal(replay.handle, originals[0]);
  useful(await owner.runtime.invoke({ title: "x".repeat(90) }), a.description.generationId, 80);
  await closeOwner(owner);
  return { attemptLimit: 2, failedAttemptsRetained: 2, refusal: "attempt-capacity", originalHandleReplayed: true,
    extraEvaluations: 0, extraFiles: 0 };
}

export async function observeReceiptCapacity(context: AggregateContext) {
  const [a, b, c, d] = ["receipt-A", "receipt-B", "receipt-C", "receipt-D"]
    .map(name => candidateFor(context.captured.replacement, name));
  assert.ok(a && b && c && d);
  const budget = createNativeReviewBudget(2);
  const owner = await openAggregateOwner(context, { domainId: "fixture/receipt-capacity", candidates: [a, b, c, d],
    budget, receiptCapacity: 2 });
  assert.equal((await start(owner, b).completion).publication.status, "committed");
  const first = owner.host.checkpoint().receipts[0];
  assert.ok(first);
  assert.equal((await start(owner, c).completion).publication.status, "committed");
  const history = owner.host.checkpoint();
  const refused = await start(owner, d).completion;
  assert.deepEqual(refused.publication, { status: "refused", reason: "receipt-capacity" });
  assert.equal(refused.preparation.status, "ready");
  assert.deepEqual(owner.host.checkpoint(), history);
  assert.equal(await owner.host.authority.publish(first.request), first);
  assert.deepEqual(owner.host.checkpoint(), history);
  assert.equal(owner.runtime.inspect().attempts.length, 3);
  useful(await owner.runtime.invoke({ title: "x".repeat(90) }), c.description.generationId, 5);
  const rejectedCandidate = owner.environment.records[3];
  assert.ok(rejectedCandidate && rejectedCandidate.file.fd === -1 && rejectedCandidate.releases === 1);
  await closeOwner(owner);
  assert.deepEqual(budget.observed, { held: 0, peak: 2, opened: 4, closed: 4, refused: 0, openFailures: 0 });
  return { receiptLimit: 2, retainedReceipts: 2, retainedAttempts: 3, refusal: "receipt-capacity",
    originalReceiptReplayed: true, refusedCandidateClosed: true, opened: 4, closed: 4 };
}

/** A successful, separate process supplies active-renewal evidence without cleanup debt. */
export async function observeRepeatedReview(input: AggregateReviewInputs) {
  return withAggregateContext(input, async context => {
    const candidates = [candidateFor(context.captured.initial, "repeat-0")];
    for (let index = 1; index <= 16; index++) candidates.push(candidateFor(
      index % 2 === 0 && index !== 2 ? context.captured.initial : context.captured.replacement, `repeat-${index}`, index + 4));
    const initial = candidates[0];
    assert.ok(initial);
    const budget = createNativeReviewBudget(2);
    const owner = await openAggregateOwner(context, { domainId: "fixture/repeated-review", candidates, budget,
      receiptCapacity: 20, limits: { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 } });
    owner.host.setGrant(true);
    useful(await owner.runtime.invoke({ title: "x".repeat(90), publish: true }), initial.description.generationId, 80, true);
    for (let index = 1; index <= 16; index++) {
      const candidate = candidates[index];
      assert.ok(candidate);
      if (index === 2) {
        const prior = candidates[index - 1];
        assert.ok(prior);
        assert.deepEqual(owner.host.checkpoint().current, prior.description);
        assert.equal(candidate.artifact, prior.artifact, "Configuration-only replacement retains the same captured artifact");
        assert.equal(candidate.artifact.facts.digest, prior.artifact.facts.digest);
        assert.notEqual(candidate.description.closureId, prior.description.closureId);
        assert.deepEqual(reviewConfiguration(prior), { limit: 5 });
        assert.deepEqual(reviewConfiguration(candidate), { limit: 6 });
      }
      const originalReceipts = owner.host.checkpoint().receipts;
      assert.equal((await start(owner, candidate, `replace-${index}`).completion).publication.status, "committed");
      useful(await owner.runtime.invoke({ title: "x".repeat(90), publish: true }), candidate.description.generationId, index + 4, true);
      const checkpoint = owner.host.checkpoint();
      assert.deepEqual(checkpoint.receipts.slice(0, index - 1), originalReceipts);
      if (index === 2) assert.deepEqual(checkpoint.receipts[1]?.request.candidate, candidate.description);
      assert.equal(owner.runtime.inspect().attempts.length, index);
      assert.equal(budget.observed.held, 1);
      const predecessor = owner.environment.records[index - 1];
      assert.ok(predecessor && predecessor.file.fd === -1 && predecessor.releases === 1);
      await assert.rejects(predecessor.file.stat(), { code: "EBADF" });
      await context.borrowed.stat();
    }
    const refusedCandidate = candidateFor(context.captured.replacement, "repeat-overflow", 21);
    const before = { ...context.witness };
    assert.deepEqual(owner.runtime.startUpdate({ attemptId: "repeat-overflow", candidate: refusedCandidate.description }),
      { status: "refused", reason: "attempt-capacity" });
    assert.deepEqual(context.witness, before);
    assert.equal(owner.environment.records.length, 17);
    assert.equal(owner.host.checkpoint().receipts.length, 16);
    const authorityBeforeClose = owner.host.checkpoint();
    owner.host.setGrant(false);
    await closeOwner(owner);
    assert.deepEqual(owner.host.checkpoint(), authorityBeforeClose);
    assert.deepEqual(await owner.runtime.invoke({ title: "x".repeat(90) }), { status: "refused", reason: "boundary-closed" });
    const checkpointPublished = await persistActiveReviewCheckpoint(input.activeCheckpointPath, owner);
    assert.deepEqual(checkpointPublished, { status: "persisted", profile: "orderly-active-host-checkpoint", retainedReceipts: 16 });
    assert.deepEqual(context.witness, { evaluations: 17, effects: 17 });
    assert.deepEqual(budget.observed, { held: 0, peak: 2, opened: 17, closed: 17, refused: 0, openFailures: 0 });
    return { profile: "sixteen-replacements-orderly-active-checkpoint", replacements: 16, usefulGenerations: 17,
      attemptLimit: 16, attemptRefusal: "attempt-capacity", retainedReceipts: 16, checkpointPublished,
      peakNative: 2, filesOpened: 17, filesClosed: 17, evaluations: 17, effects: 17,
      borrowedSiblingPreserved: true, userDataPreserved: true };
  });
}
