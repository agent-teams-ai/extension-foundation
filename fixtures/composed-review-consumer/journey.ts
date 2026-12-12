import assert from "node:assert/strict";
import { rm, stat } from "node:fs/promises";
import type { InvocationOutcome, UpdateRuntime } from "live-module-updates";
import type { createReviewAuthority } from "./authority.js";
import type { captureReviewCandidates } from "./candidate.js";
import type { ReviewCommand, ReviewResult } from "./contracts.js";
import type { invocationBarriers } from "./controls.js";
import type { ReviewEnvironment } from "./native-resource.js";
import { persistOrderlyDisabledCheckpoint } from "./orderly-restart.js";

function returned(outcome: InvocationOutcome<ReviewResult>, generationId: string, expected: ReviewResult) {
  assert.equal(outcome.status, "returned");
  if (outcome.status !== "returned") throw new Error("review-did-not-return", { cause: outcome });
  assert.equal(outcome.generationId, generationId);
  assert.deepEqual(outcome.value, expected);
  return outcome.value;
}

interface JourneyInputs {
  readonly runtime: UpdateRuntime<readonly [ReviewCommand], ReviewResult>;
  readonly candidates: Awaited<ReturnType<typeof captureReviewCandidates>>;
  readonly host: ReturnType<typeof createReviewAuthority>;
  readonly barriers: ReturnType<typeof invocationBarriers>;
  readonly environment: ReviewEnvironment;
  readonly witness: { evaluations: number; effects: number };
  readonly checkpointPath: string;
}

async function removeOwnedArtifacts(input: JourneyInputs) {
  if (!input.runtime.inspect().ownershipReleased) return { status: "refused" as const, reason: "retained-work" as const };
  for (const record of input.environment.records) {
    assert.equal(record.file.fd, -1);
    assert.equal(record.releases, 1);
    await assert.rejects(record.file.stat(), { code: "EBADF" });
    await rm(record.path);
    await assert.rejects(stat(record.path), { code: "ENOENT" });
  }
  return { status: "removed" as const, files: input.environment.records.length };
}

async function refuseIncompatible(input: JourneyInputs) {
  const { runtime, candidates, witness, environment } = input;
  const before = { evaluations: witness.evaluations, effects: witness.effects, files: environment.records.length };
  for (const [kind, id, revision] of [["id", "document/review-rule", "2"], ["revision", "fixture/review-invocation", "1"]] as const) {
    const wrong = runtime.startUpdate({ attemptId: `wrong-facade-${kind}`, candidate: {
      ...candidates.initial.description, generationId: `wrong-facade-${kind}`, contract: { id, revision },
    } });
    assert.equal(wrong.status, "started");
    if (wrong.status !== "started") throw new Error("wrong-review-facade-did-not-enter-planning");
    const completed = await wrong.handle.completion;
    assert.deepEqual(completed.planning, { status: "refused", reason: "unsupported-review-invocation-contract" });
    assert.deepEqual(completed.preparation, { status: "not-started" });
    assert.deepEqual(await wrong.handle.firstPublication, { status: "not-requested" });
    assert.deepEqual({ evaluations: witness.evaluations, effects: witness.effects, files: environment.records.length }, before);
  }
  const bad = runtime.startUpdate({ attemptId: "review-incompatible", candidate: candidates.incompatible.description });
  if (bad.status === "refused") throw new Error("incompatible-review-did-not-enter-planning");
  const result = await bad.handle.completion;
  assert.deepEqual(result.planning, { status: "refused", reason: "unsupported-required-revision" });
  assert.deepEqual(result.preparation, { status: "not-started" });
  assert.deepEqual(await bad.handle.firstPublication, { status: "not-requested" });
  assert.deepEqual({ evaluations: witness.evaluations, effects: witness.effects, files: environment.records.length }, before);
  returned(await runtime.invoke({ title: "123456789" }), "review-A", { finding: null, published: false });
  return result.planning.reason;
}

async function observeCommandSnapshot(input: JourneyInputs) {
  const { runtime, host, barriers } = input;
  host.setGrant(true);
  try {
    for (const mutation of ["immediate", "title", "publish"] as const) {
      const gate = barriers.arm("review-A");
      const command = { title: "x".repeat(90), publish: false };
      const held = runtime.invoke(command);
      try {
        if (mutation === "immediate") { command.title = "abc"; command.publish = true; }
        await gate.entered;
        if (mutation === "title") command.title = "abc";
        if (mutation === "publish") command.publish = true;
        gate.release();
        returned(await held, "review-A", { finding: "Title length 90 exceeds 80", published: false });
        assert.deepEqual(host.writes, [], "Caller mutation cannot change an admitted read into a publish request");
      } finally { gate.release(); await held; }
    }
  } finally { host.setGrant(false); }
}

async function replaceWhileHeld(input: JourneyInputs) {
  const { runtime, candidates, host, barriers, environment } = input;
  const gate = barriers.arm("review-A");
  const held = runtime.invoke({ title: "x".repeat(90), publish: true });
  try {
    await gate.entered;
    const update = runtime.startUpdate({ attemptId: "review-A-to-B", candidate: candidates.replacement.description });
    if (update.status === "refused") throw new Error("compatible-review-refused");
    assert.equal((await update.handle.firstPublication).status, "committed");
    assert.ok(update.handle.inspect().holds.includes("work"), "Publication must not silently release held A");
    const first = environment.records.find(value => value.generationId === "review-A");
    assert.ok(first && first.file.fd >= 0 && first.releases === 0);
    const finding = "Title length 9 exceeds 5";
    returned(await runtime.invoke({ title: "123456789", publish: true }), "review-B", { finding, published: false });
    host.setGrant(true);
    returned(await runtime.invoke({ title: "123456789", publish: true }), "review-B", { finding, published: true });
    host.setGrant(false);
    returned(await runtime.invoke({ title: "123456789", publish: true }), "review-B", { finding, published: false });
    host.setGrant(true);
    gate.release();
    const prior = returned(await held, "review-A", { finding: "Title length 90 exceeds 80", published: false });
    const completed = await update.handle.completion;
    assert.equal(completed.publication.status, "committed");
    assert.equal(first.file.fd, -1);
    assert.equal(first.releases, 1);
    await assert.rejects(first.file.stat(), { code: "EBADF" });
    assert.deepEqual(host.writes, [finding], "Denied, revoked and stale generation calls cannot write");
    await environment.borrowed.stat();
    return { finding, held: prior.finding, receipt: completed.publication.status };
  } finally { gate.release(); await held; }
}

async function disableDrainRemove(input: JourneyInputs) {
  const { runtime, host, barriers, environment, witness } = input;
  const gate = barriers.arm("review-B");
  const held = runtime.invoke({ title: "123456789", publish: true });
  try {
    await gate.entered;
    host.disable();
    const closing = runtime.close();
    const refused = await runtime.invoke({ title: "123456789" });
    assert.equal(refused.status, "refused");
    if (refused.status !== "refused") throw new Error("disabled-review-entered-provider");
    assert.equal(refused.reason, "boundary-closed");
    const current = environment.records.find(value => value.generationId === "review-B");
    assert.ok(current && current.file.fd >= 0 && current.releases === 0);
    assert.equal(runtime.inspect().ownershipReleased, false);
    assert.deepEqual(await removeOwnedArtifacts(input), { status: "refused", reason: "retained-work" });
    await stat(current.path);
    gate.release();
    returned(await held, "review-B", { finding: "Title length 9 exceeds 5", published: false });
    const closed = await closing;
    assert.equal(closed.complete, true);
    assert.equal(runtime.inspect().ownershipReleased, true);
    const removed = await removeOwnedArtifacts(input);
    assert.deepEqual(removed, { status: "removed", files: 2 });
    await environment.borrowed.stat();
    const beforeCheckpoint = { ...witness };
    const checkpointPublished = await persistOrderlyDisabledCheckpoint(input.checkpointPath, host.checkpoint());
    assert.deepEqual(witness, beforeCheckpoint, "Persisting disabled state cannot evaluate or invoke a provider");
    return { disabledReason: refused.reason, removedFiles: environment.records.length, checkpointPublished };
  } finally { gate.release(); await held; }
}

export async function runReviewJourney(input: JourneyInputs) {
  returned(await input.runtime.invoke({ title: "123456789" }), "review-A", { finding: null, published: false });
  await observeCommandSnapshot(input);
  const incompatible = await refuseIncompatible(input);
  const replacement = await replaceWhileHeld(input);
  const stopped = await disableDrainRemove(input);
  assert.deepEqual(input.witness, { evaluations: 2, effects: 1 });
  return { incompatible, ...replacement, ...stopped };
}
