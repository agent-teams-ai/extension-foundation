import assert from "node:assert/strict";
import type { CleanupReport, CloseSnapshot } from "live-module-updates";
import { readProjectCleanupReport } from "./project-entry.js";

/** Public-report projection controls. These do not assert physical cleanup. */
export function assertProjectCleanupProjection() {
  type Generation = CloseSnapshot["snapshot"]["generations"][number];
  type State = Generation["cleanup"]["latest"];
  const report: CleanupReport = { complete: true, settled: true, debts: [] };
  const success: State = { status: "settled", report };
  const generation: Generation = { generationId: "TEST/cleanup", installed: true, retained: false,
    sealed: true, pendingWork: 0, cleanup: { requested: true, original: success, latest: success, retryCount: 0 } };
  const raw: CloseSnapshot = { complete: true, snapshot: { domainId: "TEST/cleanup", closed: true, ownershipReleased: true,
    attempts: [], generations: [generation], candidates: 0, retainedPredecessors: 0, reservedPredecessors: [] } };
  const accepted = readProjectCleanupReport(raw);
  assert.ok(accepted.complete && accepted.settled && accepted.debts.length === 0);
  assert.equal(accepted.raw, raw); assert.equal(accepted.observations[0]?.original, success);
  for (const snapshot of [{ ...raw.snapshot, closed: false }, { ...raw.snapshot, ownershipReleased: false }]) {
    const retained = readProjectCleanupReport({ complete: true, snapshot });
    assert.equal(retained.complete, false); assert.ok(retained.debts.length > 0);
  }
  const pending: State = { status: "pending" };
  const live: CloseSnapshot = { ...raw, snapshot: { ...raw.snapshot, generations: [{ ...generation, sealed: false,
    pendingWork: 1, cleanup: { ...generation.cleanup, latest: pending } }] } };
  const denied = readProjectCleanupReport(live);
  assert.equal(denied.complete, false); assert.equal(denied.settled, false); assert.ok(denied.debts.length > 0);
  assert.equal(denied.observations[0]?.latest, pending);
  const debt = { code: "TEST/native-debt" };
  const incomplete: State = { status: "settled", report: { complete: false, settled: true, debts: [debt] } };
  const withDebt = readProjectCleanupReport({ ...raw, complete: false, snapshot: { ...raw.snapshot,
    generations: [{ ...generation, cleanup: { ...generation.cleanup, latest: incomplete } }] } });
  assert.equal(withDebt.complete, false); assert.ok(withDebt.debts.includes(debt));
  const failed: State = { status: "failed", cause: "TEST/close-failed", retryable: false };
  const malformed: CloseSnapshot = { ...raw, snapshot: { ...raw.snapshot, generations: [], attempts: [{
    attemptId: "TEST/malformed", candidate: { generationId: "TEST/candidate", closureId: "TEST/closure",
      contract: { id: "TEST/call", revision: "1" }, profile: "cooperative-operation-v1" },
    planning: { status: "failed", cause: "TEST/invalid-preparation" }, preparation: { status: "failed", cause: "TEST/invalid-preparation" },
    publication: { status: "not-requested" }, adoption: { status: "not-requested" }, settled: true, holds: [],
    unregisteredCleanup: { requested: true, original: pending, latest: failed, retryCount: 0 },
  }] } };
  const unregistered = readProjectCleanupReport(malformed);
  assert.equal(unregistered.complete, false); assert.equal(unregistered.settled, false);
  assert.ok(unregistered.debts.length > 0); assert.equal(unregistered.observations[0]?.latest, failed);
  const recovered = readProjectCleanupReport({ ...raw, snapshot: { ...raw.snapshot, generations: [{ ...generation,
    cleanup: { requested: true, original: failed, latest: success, retryCount: 1 } }] } });
  assert.ok(recovered.complete && recovered.settled && recovered.debts.length === 0);
  assert.equal(recovered.observations[0]?.original, failed, "A successful latest report cannot rewrite original failure");
  const unknown: CleanupReport = { complete: false, settled: false, debts: [] };
  const unknownView = readProjectCleanupReport(unknown);
  assert.equal(unknownView.complete, false); assert.equal(unknownView.settled, false); assert.ok(unknownView.debts.length > 0);
  assert.equal(unknownView.raw, unknown); assert.deepEqual(unknown.debts, []);
  return { profile: "project-cleanup-owner-projection", passed: true };
}
