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
  const { unregisteredCleanup: _unregistered, ...attempt } = malformed.snapshot.attempts[0]!;
  const debtGeneration: Generation = { ...generation, cleanup: { requested: true, original: incomplete, latest: incomplete, retryCount: 0 } };
  const duplicate = readProjectCleanupReport({ ...raw, complete: false, snapshot: { ...raw.snapshot,
    generations: [debtGeneration], attempts: [{ ...attempt, candidateLifetime: debtGeneration, predecessorLifetime: debtGeneration }] } });
  assert.equal(duplicate.observations.length, 1, "One generation owner is observed once across runtime/attempt aliases");
  assert.equal(duplicate.debts.filter(value => value === debt).length, 1);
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

/** Actual public installed LMU owns each close flight; the TEST Host owns the native file. */
export async function assertInstalledProjectCleanupModes(parent: string) {
  const { mkdtemp, open, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { createUpdateRuntime } = await import("live-module-updates");
  const directory = await mkdtemp(join(parent, "r6-cleanup-modes-"));
  const observations = [];
  try {
    for (const mode of ["pending", "settled-debt", "nonretryable"] as const) {
      const file = await open(join(directory, mode), "wx+");
      const entered = Promise.withResolvers<void>(); const resume = Promise.withResolvers<void>();
      let calls = 0; let nativeCloses = 0;
      const resourceCloses = { native: 0, operator: 0 };
      const clean: CleanupReport = { complete: true, settled: true, debts: [] };
      const debt = Object.freeze({ code: "TEST/explicit-native-debt", resource: mode });
      const candidate = { generationId: "TEST/r6-" + mode, closureId: "TEST/r6-cleanup", contract: { id: "TEST/r6", revision: "1" }, profile: "cooperative-operation-v1" as const };
      const release = async (): Promise<CleanupReport> => {
        calls++; entered.resolve();
        if (mode === "pending") await resume.promise;
        if (mode === "nonretryable") return { complete: false, settled: false, debts: [debt] };
        if (mode === "settled-debt" && calls === 1) return { complete: false, settled: true, debts: [debt] };
        await file.close(); nativeCloses++; resourceCloses.native++; return clean;
      };
      const runtime = createUpdateRuntime<readonly [], string>({ domainId: candidate.generationId,
        authority: { read: () => ({ domainId: candidate.generationId, head: { generationId: candidate.generationId, revision: "1" }, basis: "TEST/cleanup" }),
          publish: () => { throw new Error("cleanup control cannot publish"); }, lookup: async () => ({ status: "unknown" }) },
        compatibility: { check: () => { throw new Error("cleanup control cannot plan"); } },
        preparation: { open: () => { throw new Error("cleanup control cannot prepare"); } },
        initial: { candidate, invoke: () => "native-owner-live", release },
        limits: { maxAttempts: 1, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 1 } });
      try {
        assert.equal((await runtime.invoke()).status, "returned");
        const flight = runtime.close(); await entered.promise;
        assert.equal(runtime.close(), flight);
        if (mode === "pending") {
          const blocked = await runtime.retryCleanup();
          assert.equal(blocked.ownershipReleased, false);
          assert.equal(blocked.generations[0]?.cleanup.latest.status, "pending");
          assert.equal(calls, 1); assert.equal(nativeCloses, 0); await file.stat();
          resume.resolve();
        }
        const original = await flight;
        const saved = JSON.stringify(original);
        const first = original.snapshot.generations[0];
        if (mode === "settled-debt") {
          assert.ok(first !== undefined);
          assert.equal(original.complete, false); assert.equal(first.cleanup.original.status, "settled");
          assert.ok(first.cleanup.original.status === "settled" && first.cleanup.original.report.debts.includes(debt));
          assert.equal(calls, 1); assert.equal(nativeCloses, 0); await file.stat();
          const latest = await runtime.retryCleanup();
          assert.equal(latest.ownershipReleased, true); assert.equal(calls, 2); assert.equal(nativeCloses, 1);
        } else if (mode === "nonretryable") {
          assert.ok(first !== undefined);
          assert.equal(original.complete, false); assert.equal(first.cleanup.original.status, "failed");
          assert.ok(first.cleanup.original.status === "failed" && first.cleanup.original.retryable === false);
          const latest = await runtime.retryCleanup(); await runtime.retryCleanup();
          assert.equal(latest.ownershipReleased, false); assert.equal(calls, 1); assert.equal(nativeCloses, 0);
          assert.equal(latest.generations[0]?.cleanup.latest, first.cleanup.original);
          assert.equal(latest.generations[0]?.cleanup.retryCount, 0); await file.stat();
        } else {
          assert.equal(original.complete, true); assert.equal(calls, 1); assert.equal(nativeCloses, 1);
        }
        assert.equal(runtime.close(), flight); assert.equal(await runtime.close(), original);
        assert.equal(JSON.stringify(original), saved, "Recovery/refusal must preserve the original SDK report");
        if (nativeCloses === 1) await assert.rejects(file.stat(), { code: "EBADF" });
        observations.push({ mode, cleanupCalls: calls, nativeCloses, resourceCloses, originalComplete: original.complete,
          originalState: first?.cleanup.original.status ?? "forgotten", retryable: first?.cleanup.original.status === "failed" ? first.cleanup.original.retryable : null,
          ownershipReleased: runtime.inspect().ownershipReleased, originalReportUnchanged: true, hiddenRetries: 0 });
      } finally {
        resume.resolve(); await runtime.close();
        // A nonretryable invalid observation cannot authorize LMU cleanup. The TEST
        // operator closes its retained descriptor out of band after recording refusal.
        if (nativeCloses === 0) { await file.close(); resourceCloses.operator++; }
        await assert.rejects(file.stat(), { code: "EBADF" });
      }
    }
    return { profile: "installed-lmu-cleanup-modes", observations };
  } finally { await rm(directory, { recursive: true }); }
}
