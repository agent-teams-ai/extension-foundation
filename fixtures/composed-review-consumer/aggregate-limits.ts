import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { candidateFor, closeOwner, openAggregateOwner, start, useful, type AggregateContext } from "./aggregate-context.js";
import { createNativeReviewBudget, reviewResourcePath } from "./native-resource.js";

export async function observeSharedNativeCapacity(context: AggregateContext) {
  const budget = createNativeReviewBudget(3);
  const leftA = candidateFor(context.captured.initial, "capacity-A");
  const leftB = candidateFor(context.captured.replacement, "capacity-B");
  const rightA = candidateFor(context.captured.initial, "capacity-A", 40);
  const rightB = candidateFor(context.captured.replacement, "capacity-B");
  const rightC = candidateFor(context.captured.replacement, "capacity-right-C");
  const rightD = candidateFor(context.captured.replacement, "capacity-right-D");
  const left = await openAggregateOwner(context, { domainId: "fixture/capacity-left", candidates: [leftA, leftB], budget });
  const right = await openAggregateOwner(context, { domainId: "fixture/capacity-right", candidates: [rightA, rightB, rightC, rightD], budget });
  assert.equal(leftA.description.generationId, rightA.description.generationId);
  assert.equal(left.environment.directory, right.environment.directory, "Both domains use the same physical parent");
  assert.notEqual(left.environment.records[0]!.path, right.environment.records[0]!.path);
  useful(await left.runtime.invoke({ title: "x".repeat(90) }), leftA.description.generationId, 80);
  useful(await right.runtime.invoke({ title: "x".repeat(90) }), rightA.description.generationId, 40);
  const gate = left.barriers.arm(leftA.description.generationId);
  const held = left.runtime.invoke({ title: "x".repeat(90) });
  try {
    await gate.entered;
    const replacement = start(left, leftB);
    assert.equal((await replacement.firstPublication).status, "committed");
    assert.equal(budget.observed.held, 3);
    const before = context.witness.evaluations;
    const refused = await start(right, rightB).completion;
    assert.equal(refused.preparation.status, "failed");
    assert.equal(refused.publication.status, "not-requested");
    assert.equal(right.environment.records.length, 1);
    assert.equal(context.witness.evaluations, before);
    assert.equal(budget.observed.refused, 1);
    useful(await right.runtime.invoke({ title: "x".repeat(90) }), rightA.description.generationId, 40);
    gate.release();
    useful(await held, leftA.description.generationId, 80);
    await replacement.completion;
    const retired = left.environment.records[0];
    assert.ok(retired && retired.file.fd === -1 && retired.releases === 1);
    await assert.rejects(retired.file.stat(), { code: "EBADF" });
    assert.equal(budget.observed.held, 2);
    // A real exclusive-open failure must return its already acquired permit.
    // This Host-owned blocker is not a generation FD or a fabricated IO result.
    const blocker = reviewResourcePath(right.environment.directory, right.host.authority.read().domainId, rightC.description.generationId);
    await writeFile(blocker, "existing-host-control", { flag: "wx" });
    const failedOpen = start(right, rightC);
    const originalOpenFailure = await failedOpen.completion;
    assert.equal(originalOpenFailure.preparation.status, "failed");
    assert.match(String(originalOpenFailure.preparation.cause), /EEXIST/u);
    assert.equal(originalOpenFailure.publication.status, "not-requested");
    assert.equal(right.environment.records.length, 1);
    assert.equal(context.witness.evaluations, before);
    assert.equal(budget.observed.held, 2);
    assert.equal(budget.observed.openFailures, 1);
    assert.equal(await readFile(blocker, "utf8"), "existing-host-control");
    await rm(blocker);
    assert.equal((await start(right, rightD).completion).publication.status, "committed");
    useful(await right.runtime.invoke({ title: "x".repeat(90) }), rightD.description.generationId, 5);
    assert.equal(await failedOpen.completion, originalOpenFailure);
    assert.equal(failedOpen.inspect().preparation.status, "failed");
    await closeOwner(left);
    useful(await right.runtime.invoke({ title: "x".repeat(90) }), rightD.description.generationId, 5);
    assert.ok(right.environment.records.at(-1)!.file.fd >= 0, "Closing one domain preserves the other's actual native owner");
    await closeOwner(right);
    assert.deepEqual(budget.observed, { held: 0, peak: 3, opened: 4, closed: 4, refused: 1, openFailures: 1 });
    return { capacity: budget.capacity, domains: 2, ...budget.observed, retirementRestoredAdmission: true,
      openFailure: "EEXIST", originalOpenFailureUnchanged: true };
  } finally { gate.release(); await held; }
}

export async function observeCandidateCapacity(context: AggregateContext) {
  const budget = createNativeReviewBudget(2);
  const [a, b, c] = ["candidate-A", "candidate-B", "candidate-C"].map(name => candidateFor(context.captured.replacement, name));
  assert.ok(a && b && c);
  const entered = Promise.withResolvers<void>();
  const proceed = Promise.withResolvers<void>();
  const owner = await openAggregateOwner(context, { domainId: "fixture/candidate-capacity", candidates: [a, b, c], budget,
    afterAcquire: async record => {
      if (record.generationId === b.description.generationId) { entered.resolve(); await proceed.promise; }
    } });
  const update = start(owner, b);
  try {
    await entered.promise;
    assert.equal(owner.runtime.inspect().candidates, 1);
    assert.equal(owner.environment.records.length, 2, "The held preparation owns a real FD");
    assert.equal(owner.environment.records[1]?.releases, 0);
    const before = context.witness.evaluations;
    assert.deepEqual(owner.runtime.startUpdate({ attemptId: "candidate-overflow", candidate: c.description }),
      { status: "refused", reason: "candidate-capacity" });
    assert.equal(context.witness.evaluations, before);
    assert.equal(owner.environment.records.length, 2);
    useful(await owner.runtime.invoke({ title: "x".repeat(90) }), a.description.generationId, 5);
    proceed.resolve();
    assert.equal((await update.completion).publication.status, "committed");
    assert.equal((await start(owner, c).completion).publication.status, "committed");
    useful(await owner.runtime.invoke({ title: "x".repeat(90) }), c.description.generationId, 5);
    await closeOwner(owner);
    assert.deepEqual(budget.observed, { held: 0, peak: 2, opened: 3, closed: 3, refused: 0, openFailures: 0 });
    return { limit: 1, refusal: "candidate-capacity", opened: 3, closed: 3, subsequentPreparation: "committed" };
  } finally { proceed.resolve(); await update.completion; }
}

export async function observeRetentionCapacity(context: AggregateContext) {
  const budget = createNativeReviewBudget(3);
  const [a, b, c, d] = ["retained-A", "retained-B", "retained-C", "retained-D"]
    .map(name => candidateFor(context.captured.replacement, name));
  assert.ok(a && b && c && d);
  const owner = await openAggregateOwner(context, { domainId: "fixture/retained-capacity", candidates: [a, b, c, d], budget,
    limits: { maxAttempts: 4, maxCandidates: 1, maxRetainedPredecessors: 2, maxActiveWork: 4 } });
  const gateA = owner.barriers.arm(a.description.generationId);
  const heldA = owner.runtime.invoke({ title: "x".repeat(90) });
  await gateA.entered;
  const updateB = start(owner, b);
  assert.equal((await updateB.firstPublication).status, "committed");
  const gateB = owner.barriers.arm(b.description.generationId);
  const heldB = owner.runtime.invoke({ title: "x".repeat(90) });
  try {
    await gateB.entered;
    const updateC = start(owner, c);
    assert.equal((await updateC.firstPublication).status, "committed");
    assert.equal(owner.runtime.inspect().retainedPredecessors, 2);
    const before = context.witness.evaluations;
    assert.deepEqual(owner.runtime.startUpdate({ attemptId: "retained-overflow", candidate: d.description }),
      { status: "refused", reason: "retention-capacity" });
    assert.equal(context.witness.evaluations, before);
    assert.equal(owner.environment.records.length, 3);
    gateA.release();
    useful(await heldA, a.description.generationId, 5);
    await updateB.completion;
    assert.equal(owner.runtime.inspect().retainedPredecessors, 1);
    assert.equal((await start(owner, d).completion).publication.status, "committed");
    useful(await owner.runtime.invoke({ title: "x".repeat(90) }), d.description.generationId, 5);
    gateB.release();
    useful(await heldB, b.description.generationId, 5);
    await updateC.completion;
    await closeOwner(owner);
    assert.equal(budget.observed.held, 0);
    assert.equal(budget.observed.peak, 3);
    return { limit: 2, peakRetained: 2, refusal: "retention-capacity", opened: 4, closed: 4 };
  } finally { gateA.release(); gateB.release(); await Promise.all([heldA, heldB]); }
}

export async function observeWorkCapacity(context: AggregateContext) {
  const budget = createNativeReviewBudget(2);
  const a = candidateFor(context.captured.initial, "work-A");
  const b = candidateFor(context.captured.replacement, "work-B");
  const owner = await openAggregateOwner(context, { domainId: "fixture/work-capacity", candidates: [a, b], budget });
  const gates = [owner.barriers.arm(a.description.generationId), owner.barriers.arm(a.description.generationId)];
  const held = [owner.runtime.invoke({ title: "x".repeat(90) }), owner.runtime.invoke({ title: "x".repeat(90) })];
  try {
    await Promise.all(gates.map(gate => gate.entered));
    const update = start(owner, b);
    assert.equal((await update.firstPublication).status, "committed");
    gates.push(owner.barriers.arm(b.description.generationId), owner.barriers.arm(b.description.generationId));
    held.push(owner.runtime.invoke({ title: "x".repeat(90) }), owner.runtime.invoke({ title: "x".repeat(90) }));
    await Promise.all(gates.map(gate => gate.entered));
    assert.equal(owner.runtime.inspect().generations.reduce((total, value) => total + value.pendingWork, 0), 4);
    assert.equal(owner.barriers.invoked.length, 4);
    assert.deepEqual(await owner.runtime.invoke({ title: "x".repeat(90) }), { status: "refused", reason: "work-capacity" });
    assert.equal(owner.barriers.invoked.length, 4, "The refused fifth call never enters the native provider body");
    gates[0]!.release();
    // Native reads can reorder entry: the first gate may belong to either original A call.
    // Both original promises remain retained and are awaited below.
    useful(await Promise.race(held.slice(0, 2)), a.description.generationId, 80);
    assert.equal(owner.runtime.inspect().generations.reduce((total, value) => total + value.pendingWork, 0), 3);
    useful(await owner.runtime.invoke({ title: "x".repeat(90) }), b.description.generationId, 5);
    for (const gate of gates) gate.release();
    for (const [index, promise] of held.entries()) useful(await promise,
      index < 2 ? a.description.generationId : b.description.generationId, index < 2 ? 80 : 5);
    await update.completion;
    await closeOwner(owner);
    assert.equal(owner.barriers.invoked.length, 5);
    return { limit: 4, peakPending: 4, refusal: "work-capacity", admittedCalls: 5, generations: 2, oneSlotRestored: true };
  } finally { for (const gate of gates) gate.release(); await Promise.all(held); }
}
