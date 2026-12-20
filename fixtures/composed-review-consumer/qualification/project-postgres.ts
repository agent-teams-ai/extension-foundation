import assert from "node:assert/strict";
import { fstatSync, readdirSync, statSync } from "node:fs";
import { mkdtemp, open, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createArtifactPlanner } from "@extension-foundation/artifact-planner";
import { createNodeArtifactVerifier, type NodeArtifactVerifier } from "@extension-foundation/node-artifact";
import { openPostgresAuthorityStore } from "live-module-updates/postgres";
import type { CandidateDescription, UpdateHandle, UpdateRuntime } from "live-module-updates";
import { captureProjectBasis, createProjectQuotaPorts, createProjectReviewPorts, sameProjectCandidate,
  createNativeReviewBudget, invocationBarriers, type NativeReviewRecord, type ProjectReviewEnvironment, type ProjectSelection, type ProjectQuotaSelection } from "./project-entry.js";
import { createSharedDependencySelection, selectMultiProjectCandidates, type ProjectReviewInputs } from "./project-consumer.js";
import { startPostgresHostProxy, type PostgresFaultObservation } from "../../../tests/qualification/artifact/lmu-postgres-host-proxy.js";
import { createPersonalTitlePolicy, type PersonalTitleBasis } from "./personal-title-policy.js";
import { createProjectAuthority, createProjectReviewHost, readProjectCleanupReport } from "./project-entry.js";
import { observePersonalTitlePolicyControls } from "./personal-title-policy-controls.js";
import { assertProjectCleanupProjection } from "./project-cleanup-controls.js";

interface DurableInput {
  readonly fixture: ProjectReviewInputs;
  readonly socket: string;
  readonly root: string;
  readonly postgresBin: string;
}
type Phase = "seed" | "missing" | "crash-before" | "restart" | "verify-rollback" | "verify-disabled";
const interruptedAttempt = "durable-interrupted-rollback";
const interruptedGeneration = "multi-interrupted-A";
const limits = { maxAttempts: 8, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 };
const history = { maxAttempts: 8, maxBytes: 128 * 1024 };

function lockDescriptor(path: string): number {
  const identity = statSync(path, { bigint: true });
  const matches = readdirSync("/proc/self/fd").map(Number).filter(fd => {
    try { const candidate = fstatSync(fd, { bigint: true }); return candidate.dev === identity.dev && candidate.ino === identity.ino; }
    catch (cause) {
      if (cause instanceof Error && "code" in cause && cause.code === "EBADF") return false;
      throw cause;
    }
  });
  assert.equal(matches.length, 1, "The exec'd owner must retain the exact native lock descriptor");
  return matches[0]!;
}

function start<A extends readonly unknown[], R>(runtime: UpdateRuntime<A, R>, attemptId: string, candidate: CandidateDescription): UpdateHandle {
  const result = runtime.startUpdate({ attemptId, candidate });
  assert.equal(result.status, "started");
  return result.handle;
}

async function observe(input: DurableInput, domain: "review" | "quota", phase: Phase) {
  const fixture = input.fixture;
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(
    import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const verifier = createNodeArtifactVerifier({ tools: fixture.tools, stagingRoot: fixture.stagingRoot });
  const basis = captureProjectBasis({ domainId: "project/review-main", installationId: "project/installation-main",
    scope: fixture.initial.expected.scope, target: fixture.initial.expected.target },
  { desiredRevision: "project/desired-1", configurationRevision: "project/config-1", review: { limit: 80 } });
  const { multiA, multiB, selectRollback } = await selectMultiProjectCandidates(fixture, basis, planner, verifier);
  const rollback = domain === "review" && (phase === "crash-before" || phase === "restart" ||
    phase === "verify-rollback" || phase === "verify-disabled")
    ? await selectRollback(phase === "crash-before" ? interruptedGeneration : undefined) : undefined;
  const first = domain === "review" ? multiA.review : multiA.quota;
  const path = join(input.root, domain + ".lock");
  const scratch = await mkdtemp(join(input.root, "generation-"));
  const borrowed = await open(join(input.root, "borrowed.txt"), "r");
  const records: NativeReviewRecord[] = [];
  const observations = { evaluations: 0, effects: 0 };
  let receiverCalls = 0;
  const budget = createNativeReviewBudget(3);
  const barriers = invocationBarriers();
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  let session: Awaited<ReturnType<typeof store.open>> | undefined;
  try {
    session = await store.open({ domainId: first.installation.domainId, incarnation: "ef-project-v1",
      initial: first.candidate.description, history, lock: { path, fd: lockDescriptor(path) } });
    const owner = session;
    const originalHead = owner.inspect().head;
    let desired = domain === "review" && phase !== "seed" ? multiB.review.basisId : first.basisId;
    if (phase === "verify-rollback" || phase === "verify-disabled") {
      assert.ok(rollback);
      desired = rollback.basisId;
    }
    const isCurrent = (id: string) => owner.inspect().enabled && desired === id;
    const environment: ProjectReviewEnvironment = { directory: scratch, borrowed, records, observations, budget,
      beforeInvoke: barriers.beforeInvoke,
      afterAcquire: async record => {
        if (record.generationId === "multi-C") assert.equal(await owner.invalidateBasis(), "applied");
        if (phase !== "crash-before" || record.generationId !== interruptedGeneration) return;
        // Only this disposable worker dies, after LMU's real reservation and before candidate evaluation/publication.
        assert.ok(rollback);
        const original = await owner.original(interruptedAttempt);
        assert.ok(original.status === "known");
        assert.equal(original.disposition, "reserved");
        assert.equal(original.receipt, undefined);
        assert.deepEqual(original.request.candidate, rollback.candidate.description);
        const state = owner.inspect();
        assert.deepEqual(state.candidate, multiB.review.candidate.description);
        assert.equal(state.history.attempts, 3);
        assert.deepEqual(records.map(value => value.generationId), ["multi-B", interruptedGeneration]);
        assert.equal(observations.evaluations, 1);
        assert.equal(observations.effects, 0);
        assert.equal(receiverCalls, 0);
        assert.equal(budget.observed.held, 2);
        const owned = records.map(value => {
          assert.ok(value.file.fd >= 0);
          assert.equal(value.closeAttempts, 0);
          assert.equal(value.releases, 0);
          const identity = fstatSync(value.file.fd, { bigint: true });
          return { generationId: value.generationId, name: basename(value.path),
            device: String(identity.dev), inode: String(identity.ino) };
        });
        await borrowed.stat();
        await writeFile(join(input.root, "interrupted-rollback.json"), JSON.stringify({
          pid: process.pid, scratch: basename(scratch), owned, original,
          head: state.head, candidate: state.candidate, ownerEpoch: state.ownerEpoch, history: state.history,
          evaluations: observations.evaluations, effects: observations.effects, receiverCalls,
        }), { flag: "wx", mode: 0o600 });
        process.kill(process.pid, "SIGKILL");
        // A timeout or a normal exit is not the expected crash.
        await new Promise<never>(() => {});
      } };
    let result: unknown;
    let rollbackResult: unknown;
    let rolledBack: Awaited<ReturnType<typeof owner.original>> | undefined;
    let interrupted: Awaited<ReturnType<typeof owner.original>> | undefined;
    let committed: Awaited<ReturnType<typeof owner.original>> | undefined;
    let rejected: Awaited<ReturnType<typeof owner.original>> | undefined;
    if (domain === "review") {
      const a = multiA.review;
      const b = multiB.review;
      const c: ProjectSelection = Object.freeze({ ...b, candidate: Object.freeze({ ...b.candidate,
        description: Object.freeze({ ...b.candidate.description, generationId: "multi-C" }) }) });
      const selected = new Map((phase === "missing" ? [a, c] : [a, b, c, ...(rollback === undefined ? [] : [rollback])])
        .map(value => [value.candidate.description.generationId, value]));
      const missingRequests: CandidateDescription[] = [];
      let granted = false;
      const findings: string[] = [];
      const ports = createProjectReviewPorts(description => {
        if (phase === "missing") missingRequests.push(structuredClone(description));
        return selected.get(description.generationId);
      }, {
        isCurrent, receive: (candidate, finding) => {
          receiverCalls++;
          const state = owner.inspect();
          if (!granted || !state.enabled || !state.serving || !sameProjectCandidate(candidate, state.candidate)) return false;
          findings.push(finding);
          observations.effects++;
          return true;
        },
      }, environment);
      if (phase === "missing") {
        // The failed attach seals the session; observe the originals before closing admission.
        committed = await owner.original("durable-B");
        rejected = await owner.original("durable-stale-C");
        const checks: ReturnType<typeof ports.compatibility.check>[] = [];
        const compatibility = { check: (input: Parameters<typeof ports.compatibility.check>[0]) => {
          const checked = ports.compatibility.check(input);
          checks.push(checked);
          return checked;
        } };
        assert.deepEqual(owner.inspect().candidate, b.candidate.description);
        await assert.rejects(owner.attach({ ...ports, compatibility, limits }), /reconstruction or attachment failed/u);
        assert.deepEqual(missingRequests, [b.candidate.description]);
        assert.deepEqual(checks, [{ status: "refused", reason: "unselected-project-candidate" }]);
        assert.equal(records.length, 0);
        assert.equal(observations.evaluations, 0);
        assert.deepEqual(owner.inspect().head, originalHead);
        result = { missingCommittedCandidateRefused: true, requested: missingRequests[0], reason: "unselected-project-candidate" };
      } else {
        const attached = await owner.attach({ ...ports, limits });
        if (phase === "verify-disabled") {
          assert.deepEqual(attached, { status: "disabled" });
          assert.equal(records.length, 0);
          assert.equal(observations.evaluations, 0);
          result = { disabled: true };
        } else {
          assert.equal(attached.status, "attached");
          if (attached.status !== "attached") throw new Error("durable-review-not-attached");
          const runtime = attached.runtime;
          if (phase === "seed") {
            assert.deepEqual(await runtime.invoke({ title: "123456789" }), { status: "returned", generationId: "multi-A",
              value: { finding: null, published: false } });
            assert.equal(await owner.invalidateBasis(), "applied");
            desired = b.basisId;
            const update = start(runtime, "durable-B", b.candidate.description);
            assert.equal((await update.firstPublication).status, "committed");
            assert.equal((await update.completion).publication.status, "committed");
            const stale = start(runtime, "durable-stale-C", c.candidate.description);
            assert.equal((await stale.firstPublication).status, "rejected");
            assert.equal((await stale.completion).publication.status, "rejected");
          }
          if (phase === "crash-before") {
            assert.ok(rollback);
            assert.deepEqual(owner.inspect().candidate, b.candidate.description);
            assert.deepEqual(await runtime.invoke({ title: "123456789" }),
              { status: "returned", generationId: "multi-B", value: { finding: "Title length 9 exceeds 5", published: false } });
            assert.equal(await owner.invalidateBasis(), "applied");
            desired = rollback.basisId;
            const update = start(runtime, interruptedAttempt, rollback.candidate.description);
            await update.completion;
            throw new Error("interrupted-rollback-worker-did-not-crash");
          }
          if (phase === "restart") {
            // Reconstruction may prepare only the committed generation, not replay the interrupted operation.
            interrupted = await owner.original(interruptedAttempt);
            assert.ok(interrupted.status === "known");
            assert.equal(interrupted.disposition, "interrupted");
            assert.equal(interrupted.receipt, undefined);
            assert.equal(interrupted.request.candidate.generationId, interruptedGeneration);
            assert.deepEqual(records.map(value => value.generationId), ["multi-B"]);
            assert.equal(observations.evaluations, 1);
            assert.equal(observations.effects, 0);
            assert.equal(receiverCalls, 0);
            assert.deepEqual(findings, []);
          }
          const expected = phase === "verify-rollback" ? rollback : b;
          assert.ok(expected);
          assert.deepEqual(owner.inspect().candidate, expected.candidate.description);
          const title = phase === "verify-rollback" ? "x".repeat(90) : "123456789";
          const finding = phase === "verify-rollback" ? "Title length 90 exceeds 80" : "Title length 9 exceeds 5";
          const generationId = expected.candidate.description.generationId;
          granted = true;
          result = await runtime.invoke({ title, publish: true });
          assert.deepEqual(result, { status: "returned", generationId, value: { finding, published: true } });
          granted = false;
          assert.deepEqual(await runtime.invoke({ title, publish: true }),
            { status: "returned", generationId, value: { finding, published: false } });
          assert.deepEqual(findings, [finding]);
          if (phase === "restart") {
            assert.ok(rollback);
            const held = barriers.arm("multi-B");
            granted = true;
            const old = runtime.invoke({ title, publish: true });
            try {
              await Promise.race([held.entered, old.then(() => { throw new Error("rollback-old-work-completed-before-barrier"); })]);
              assert.equal(await owner.invalidateBasis(), "applied");
              desired = rollback.basisId;
              const update = start(runtime, "durable-rollback-A", rollback.candidate.description);
              assert.equal((await update.firstPublication).status, "committed");
              assert.ok(update.inspect().holds.includes("work"));
              const oldFile = records.find(record => record.generationId === "multi-B");
              assert.ok(oldFile && oldFile.file.fd >= 0);
              assert.equal(oldFile.closeAttempts, 0);
              assert.deepEqual(owner.inspect().candidate, rollback.candidate.description);
              rollbackResult = await runtime.invoke({ title: "x".repeat(90), publish: true });
              assert.deepEqual(rollbackResult, { status: "returned", generationId: "multi-rollback-A",
                value: { finding: "Title length 90 exceeds 80", published: true } });
              held.release();
              // B retains its admitted work but cannot publish through A's current receiver.
              assert.deepEqual(await old, { status: "returned", generationId: "multi-B", value: { finding, published: false } });
              assert.equal((await update.completion).publication.status, "committed");
              assert.equal(oldFile.file.fd, -1);
              assert.equal(oldFile.releases, 1);
              assert.deepEqual(findings, [finding, "Title length 90 exceeds 80"]);
            } finally {
              held.release();
              await Promise.allSettled([old]);
              granted = false;
            }
          }
          // Positive controls: the receiver witness observes admitted and denied explicit calls.
          assert.equal(receiverCalls, phase === "restart" ? 4 : 2);
          assert.equal(observations.effects, phase === "restart" ? 2 : 1);
          if (phase === "verify-rollback") assert.equal(await owner.setEnabled(false), "applied");
        }
      }
      committed ??= await owner.original("durable-B");
      rejected ??= await owner.original("durable-stale-C");
      assert.ok(committed.status === "known" && committed.receipt?.status === "committed");
      assert.ok(rejected.status === "known" && rejected.receipt?.status === "rejected");
      if (phase === "restart" || phase === "verify-rollback" || phase === "verify-disabled") {
        rolledBack = await owner.original("durable-rollback-A");
        assert.ok(rolledBack.status === "known" && rolledBack.receipt?.status === "committed");
        const originalInterrupted = await owner.original(interruptedAttempt);
        assert.ok(originalInterrupted.status === "known");
        assert.equal(originalInterrupted.disposition, "interrupted");
        assert.equal(originalInterrupted.receipt, undefined);
        if (interrupted !== undefined) assert.deepEqual(originalInterrupted, interrupted);
        interrupted = originalInterrupted;
      }
    } else {
      assert.ok(phase === "seed" || phase === "restart");
      const quota = multiA.quota;
      const ports = createProjectQuotaPorts(() => quota, { isCurrent }, environment);
      const attached = await owner.attach({ ...ports, limits });
      if (attached.status !== "attached") throw new Error("durable-quota-not-attached");
      result = await attached.runtime.invoke({ queue: "review", occupied: 7 });
      assert.deepEqual(result, { status: "returned", generationId: "quota-A", value: { allowed: true, free: 1 } });
      assert.deepEqual(owner.inspect().head, originalHead);
      assert.equal(owner.inspect().history.attempts, 0);
    }
    const state = owner.inspect();
    assert.equal((await owner.close()).complete, true);
    session = undefined;
    for (const record of records) {
      assert.equal(record.file.fd, -1);
      assert.equal(record.releases, 1);
      assert.equal(record.closeAttempts, 1);
      await assert.rejects(record.file.stat(), { code: "EBADF" });
    }
    assert.equal(budget.observed.held, 0);
    assert.equal(await borrowed.readFile("utf8"), "borrowed project data");
    return { domain, phase, pid: process.pid, result, head: state.head, candidate: state.candidate,
      history: state.history, ownerEpoch: state.ownerEpoch, enabled: state.enabled, committed, rejected, rolledBack, rollbackResult, interrupted,
      released: records.length, evaluations: observations.evaluations, effects: observations.effects, receiverCalls };
  } finally {
    barriers.releaseAll();
    // Failure remains a failed process; complete native cleanup is not inferred from process exit.
    try {
      if (session !== undefined) assert.equal((await session.close()).complete, true);
      await store.close();
    } finally { await borrowed.close(); }
    await rm(scratch, { recursive: true });
  }
}

/** Test-only, separate signed Review domain; no production recovery implementation. */
type AckPhase = "ack-before-update" | "ack-update" | "ack-restart" | "ack-crash-update" | "ack-crash-restart" |
  "personal-reserve-crash" | "personal-reserve-restart" | "personal-revoke-before" | "personal-revoke-after" | "personal-revoke-restart";

async function observeLostAcknowledgement(input: DurableInput, phase: AckPhase) {
  const beforeWrite = phase === "ack-before-update";
  const crash = phase === "ack-crash-update" || phase === "ack-crash-restart";
  const reservationOnly = phase === "personal-reserve-crash" || phase === "personal-reserve-restart";
  const grantControl = phase.startsWith("personal-revoke-");
  const updating = beforeWrite || phase === "ack-update" || phase === "ack-crash-update" || phase === "personal-reserve-crash" ||
    phase === "personal-revoke-before" || phase === "personal-revoke-after";
  const domain = grantControl ? phase === "personal-revoke-before" ? "personal-before" : "personal-after" :
    reservationOnly ? "personal-reserve" : beforeWrite ? "ack-before" : crash ? "ack-crash" : "ack";
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(
    import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const verifier = createNodeArtifactVerifier({ tools: input.fixture.tools, stagingRoot: input.fixture.stagingRoot });
  const basis = captureProjectBasis({ domainId: "project/review-" + domain, installationId: "project/installation-main",
    scope: input.fixture.initial.expected.scope, target: input.fixture.initial.expected.target },
  { desiredRevision: "project/desired-1", configurationRevision: "project/config-1", review: { limit: 80 } });
  const { multiA, multiB } = await selectMultiProjectCandidates(input.fixture, basis, planner, verifier);
  const a = multiA.review;
  const b = multiB.review;
  const attemptId = "durable-ack-B";
  const scratch = await mkdtemp(join(input.root, "generation-"));
  const borrowed = await open(join(input.root, "borrowed.txt"), "r");
  const records: NativeReviewRecord[] = [];
  const observations = { evaluations: 0, effects: 0 };
  const budget = createNativeReviewBudget(3);
  const barriers = invocationBarriers();
  let heldA: { readonly release: () => void; readonly outcome: Promise<unknown> } | undefined;
  let originalUpdate: UpdateHandle | undefined;
  let retainedACompleted = false;
  const selected = new Map([a, b].map(value => [value.candidate.description.generationId, value]));
  let proxy: Awaited<ReturnType<typeof startPostgresHostProxy>> | undefined;
  let store: Awaited<ReturnType<typeof openPostgresAuthorityStore>> | undefined;
  let session: Awaited<ReturnType<NonNullable<typeof store>["open"]>> | undefined;
  let fault: Promise<PostgresFaultObservation> | undefined;
  let faultObservation: PostgresFaultObservation | undefined;
  let beforeAuthorityWrite: { readonly canonicalBefore: unknown; readonly originalBefore: unknown; readonly originalAfter: unknown; readonly headAfter: unknown } | undefined;
  let firstPublicationRemainsUnknown = false;
  let uncertainReplayVerified = false;
  let receiverCalls = 0;
  let granted = false;
  let desired = updating || reservationOnly ? a.basisId : b.basisId;
  const personalBasis: PersonalTitleBasis = Object.freeze({ user: "TEST/user", workspace: "TEST/workspace",
    installation: b.installation.installationId, domainId: b.installation.domainId, artifacts: Object.freeze(b.plan.entries.map(entry => entry.digest)),
    policyRevision: "TEST/personal-policy-1", configurationRevision: b.configuration.configurationRevision,
    authorityRevision: "TEST/personal-grant-1", permission: "personal-title/button/self", candidate: b.candidate.description });
  const consentId = domain + "/personal-consent";
  const personal = createPersonalTitlePolicy({ socket: input.socket, bin: input.postgresBin, current: () => personalBasis });
  await personal.install();
  try {
    // The upstream TEST fixture only connects to this disposable cluster's Unix socket.
    // The restart phase uses the normal direct connection, without any fault fixture.
    if (updating && !grantControl) proxy = await startPostgresHostProxy(input.socket);
    store = await openPostgresAuthorityStore({ host: proxy?.host ?? input.socket,
      ...(proxy === undefined ? {} : { port: proxy.port }), database: "postgres", user: "ef_owner" });
    const path = join(input.root, domain + ".lock");
    session = await store.open({ domainId: a.installation.domainId, incarnation: "ef-project-" + domain + "-v1",
      initial: a.candidate.description, history, lock: { path, fd: lockDescriptor(path) } });
    const owner = session;
    const ports = createProjectReviewPorts(description => selected.get(description.generationId), {
      isCurrent: id => owner.inspect().enabled && desired === id,
      receive: (candidate, finding) => {
        receiverCalls++;
        const state = owner.inspect();
        if (!granted || !state.enabled || !state.serving || !sameProjectCandidate(candidate, state.candidate)) return false;
        assert.equal(finding, "Title length 9 exceeds 5");
        observations.effects++;
        return true;
      },
    }, { directory: scratch, borrowed, records, observations, budget, beforeInvoke: barriers.beforeInvoke,
      afterAcquire: async record => {
        if (!updating || record.generationId !== b.candidate.description.generationId) return;
        // LMU has already durably reserved this attempt. Arm only now, not on acquisition or reservation.
        const reserved = await owner.original(attemptId);
        assert.equal((await personal.inspect(consentId))?.attempt, attemptId, "Personal reservation is durable before candidate acquisition");
        assert.ok(reserved.status === "known");
        assert.equal(reserved.disposition, "reserved");
        assert.equal(reserved.receipt, undefined);
        assert.deepEqual(reserved.request.candidate, b.candidate.description);
        if (phase === "personal-revoke-before") {
          // Revocation is durable while preparation is paused. The actual LMU
          // conditional publication must reject its now-invalid captured basis.
          await personal.revoke(consentId);
          assert.equal(await owner.invalidateBasis(), "applied");
          return;
        }
        if (grantControl) return;
        assert.ok(proxy && fault === undefined);
        fault = proxy.arm(beforeWrite ? "publish-before-query" : "publish-commit");
      } });
    const attached = await owner.attach({ ...ports, limits });
    if (phase === "personal-revoke-restart") {
      assert.deepEqual(attached, { status: "disabled" });
      assert.equal((await personal.inspect(consentId))?.revoked, true);
      assert.equal(records.length, 0); assert.equal(observations.evaluations, 0);
      const original = await owner.original(attemptId);
      assert.ok(original.status === "known" && original.receipt?.status === "committed");
      const state = owner.inspect();
      assert.equal((await owner.close()).complete, true); session = undefined;
      return { domain, phase, pid: process.pid, disabled: true, personal: await personal.inspect(consentId),
        original, candidate: state.candidate, evaluations: 0, effects: 0 };
    }
    assert.ok(attached.status === "attached");
    const runtime = attached.runtime;
    if (updating) {
      assert.equal(await personal.confirm(consentId, personalBasis), false, "Consent requires a successful same-byte trial");
      const trialDirectory = await mkdtemp(join(input.root, "personal-trial-"));
      const trialRecords: NativeReviewRecord[] = [];
      const trialOwner = createProjectAuthority(b);
      const trialPorts = createProjectReviewPorts(description => sameProjectCandidate(description, b.candidate.description) ? b : undefined,
        { isCurrent: trialOwner.isCurrent, receive: () => false }, { directory: trialDirectory, borrowed,
          records: trialRecords, observations: { evaluations: 0, effects: 0 }, budget: createNativeReviewBudget(1), beforeInvoke: barriers.beforeInvoke });
      const trialHost = createProjectReviewHost({ initial: b, authority: trialOwner.authority, ...trialPorts });
      try {
        assert.equal(await personal.trial(consentId, personalBasis, async () => {
          const trialRuntime = await trialHost.start();
          const result = await trialRuntime.invoke({ title: "123456789" });
          assert.deepEqual(result, { status: "returned", generationId: b.candidate.description.generationId,
            value: { finding: "Title length 9 exceeds 5", published: false } });
          const cleanup = readProjectCleanupReport(await trialHost.close());
          return { successful: true, cleanupComplete: cleanup.complete && cleanup.settled && cleanup.debts.length === 0 };
        }), true);
        for (const record of trialRecords) { assert.equal(record.file.fd, -1); assert.equal(record.releases, 1); }
      } finally { await trialHost.close(); await rm(trialDirectory, { recursive: true }); }
      assert.equal(await personal.confirm(consentId, personalBasis), true);
    } else {
      // A different exec'd process reads the durable trial/consent/attempt tuple.
      assert.equal((await personal.inspect(consentId))?.attempt, attemptId);
      let restartedUpdates = 0;
      const replay = await personal.begin(consentId, attemptId, personalBasis, {
        start: () => { restartedUpdates++; return runtime.startUpdate({ attemptId, candidate: b.candidate.description }); },
        original: id => owner.original(id), reconcile: () => owner.reconcile(),
      });
      assert.equal(replay.status, "observed"); assert.equal(restartedUpdates, 0);
      assert.deepEqual(await personal.begin(consentId, attemptId + "-second", personalBasis, {
        start: () => { restartedUpdates++; }, original: id => owner.original(id), reconcile: () => owner.reconcile(),
      }), { status: "refused", reason: "consent-already-used" });
      assert.equal(restartedUpdates, 0);
      if (reservationOnly) {
        assert.ok(replay.status === "observed");
        assert.deepEqual(replay.original, { status: "unknown" });
        assert.deepEqual(owner.inspect().candidate, a.candidate.description);
        assert.equal(owner.inspect().history.attempts, 0);
        assert.deepEqual(records.map(record => record.generationId), [a.candidate.description.generationId]);
        const state = owner.inspect();
        assert.equal((await owner.close()).complete, true); session = undefined;
        for (const record of records) { assert.equal(record.file.fd, -1); assert.equal(record.releases, 1); }
        return { domain, phase, pid: process.pid, personal: await personal.inspect(consentId),
          original: replay.original, candidate: state.candidate, history: state.history, evaluations: observations.evaluations,
          effects: observations.effects, restartedUpdates, released: records.length };
      }
    }
    if (updating) {
      assert.deepEqual(await runtime.invoke({ title: "123456789" }),
        { status: "returned", generationId: "multi-A", value: { finding: null, published: false } });
      if (!crash && !grantControl) {
        // Only the surviving-process schedule can promise uninterrupted admitted work.
        const gate = barriers.arm("multi-A");
        const outcome = runtime.invoke({ title: "x".repeat(90), publish: true });
        heldA = { release: gate.release, outcome };
        await Promise.race([gate.entered, outcome.then(() => { throw new Error("ack-old-work-completed-before-barrier"); })]);
      }
      const initialHead = owner.inspect().head;
      assert.equal(await owner.invalidateBasis(), "applied");
      desired = b.basisId;
      const request = { attemptId, candidate: b.candidate.description };
      if (reservationOnly) {
        const reserved = await personal.begin(consentId, attemptId, personalBasis, {
          start: async () => {
            const personalRecord = await personal.inspect(consentId);
            assert.equal(personalRecord?.attempt, attemptId);
            assert.deepEqual(await owner.original(attemptId), { status: "unknown" });
            assert.equal(owner.inspect().history.attempts, 0);
            assert.deepEqual(records.map(record => record.generationId), [a.candidate.description.generationId]);
            await writeFile(join(input.root, "personal-reservation-crash.json"), JSON.stringify({
              domain, phase, pid: process.pid, personal: personalRecord, scratch: basename(scratch),
              owned: records.map(record => ({ name: basename(record.path), generationId: record.generationId })),
              candidate: owner.inspect().candidate, history: owner.inspect().history,
            }), { flag: "wx", mode: 0o600 });
            process.kill(process.pid, "SIGKILL");
            await new Promise<never>(() => {});
          }, original: id => owner.original(id), reconcile: () => owner.reconcile(),
        });
        assert.ok(reserved.status === "started");
        await reserved.result;
        throw new Error("personal-reservation-worker-did-not-crash");
      }
      const reservedPersonal = await personal.begin(consentId, attemptId, personalBasis, {
        start: () => start(runtime, request.attemptId, request.candidate),
        original: id => owner.original(id), reconcile: () => owner.reconcile(),
      });
      assert.ok(reservedPersonal.status === "started");
      assert.equal((await personal.inspect(consentId))?.attempt, attemptId, "Durable reservation precedes all LMU effects");
      const update = reservedPersonal.result;
      if (grantControl) {
        const publication = await update.firstPublication;
        assert.equal(publication.status, phase === "personal-revoke-before" ? "rejected" : "committed");
        if (phase === "personal-revoke-before") {
          assert.ok(publication.status === "rejected");
          assert.equal(publication.receipt.reason, "stale-basis");
          assert.deepEqual(owner.inspect().candidate, a.candidate.description);
        }
        else assert.deepEqual(owner.inspect().candidate, b.candidate.description);
        // Persist disabled ingress before returning revocation; a crash cannot
        // recreate admission from the still-present consent record.
        assert.equal(await owner.setEnabled(false), "applied");
        await personal.revoke(consentId);
        assert.equal((await update.completion).publication.status, publication.status);
        let titleReads = 0;
        const readTitle = () => { titleReads++; return "private TEST title"; };
        const grant = await personal.inspect(consentId);
        if (grant !== undefined && !grant.revoked && owner.inspect().enabled) await runtime.invoke({ title: readTitle(), publish: true });
        assert.equal(titleReads, 0, "Revoked personal admission refuses before the owner reads a title");
        assert.equal((await runtime.invoke({ title: "must-not-execute", publish: true })).status, "refused");
        const state = owner.inspect();
        const original = await owner.original(attemptId);
        assert.equal((await owner.close()).complete, true); session = undefined;
        for (const record of records) { assert.equal(record.file.fd, -1); assert.equal(record.releases, 1); }
        return { domain, phase, pid: process.pid, personal: await personal.inspect(consentId), original,
          publication: publication.status, candidate: state.candidate, disabled: true, titleReads,
          evaluations: observations.evaluations, effects: observations.effects, receiverCalls };
      }
      let secondEffects = 0;
      assert.deepEqual(await personal.begin(consentId, attemptId + "-competing-tab", personalBasis, {
        start: () => { secondEffects++; }, original: id => owner.original(id), reconcile: () => owner.reconcile(),
      }), { status: "refused", reason: "consent-already-used" });
      assert.deepEqual(await personal.begin(consentId, attemptId, { ...personalBasis, installation: "TEST/other-installation" }, {
        start: () => { secondEffects++; }, original: id => owner.original(id), reconcile: () => owner.reconcile(),
      }), { status: "refused", reason: "stale-basis" });
      assert.equal(secondEffects, 0);
      originalUpdate = update;
      const first = await update.firstPublication;
      assert.equal(first.status, "unknown");
      assert.ok(fault);
      faultObservation = await fault;
      assert.deepEqual(faultObservation, { fault: beforeWrite ? "publish-before-query" : "publish-commit", commitObserved: !beforeWrite, commitReplyForwarded: false });
      const waiting = owner.inspect();
      assert.equal(waiting.serving, false);
      assert.equal(waiting.uncertainMutations, 1);
      granted = true;
      assert.equal((await runtime.invoke({ title: "123456789", publish: true })).status, "refused");
      granted = false;
      assert.equal(receiverCalls, 0);
      assert.equal(observations.effects, 0);
      // Replaying the original while authority is uncertain must neither prepare
      // another generation nor let a changed payload borrow its attempt identity.
      const uncertainReplay = runtime.startUpdate(request);
      assert.ok(uncertainReplay.status === "replayed");
      assert.equal(uncertainReplay.handle, update);
      assert.deepEqual(runtime.startUpdate({ ...request, candidate: {
        ...request.candidate, generationId: "multi-ack-refused" } }),
      { status: "refused", reason: "attempt-payload-mismatch" });
      uncertainReplayVerified = true;
      if (beforeWrite) {
        assert.ok(proxy !== undefined);
        const { createProcessExecutor } = await import("node-or-bun");
        const { createNodeProcessAdapter } = await import("node-or-bun/node");
        const finite = createProcessExecutor(createNodeProcessAdapter());
        const sql = async (command: string) => {
          const result = await finite.run({ command: join(input.postgresBin,"psql"), args: ["--no-psqlrc","--no-password","--quiet","--tuples-only","--no-align",
            "--host",input.socket,"--username","ef_owner","--dbname","postgres","--set","ON_ERROR_STOP=1","--command",command],
            cwd:input.root,timeoutMs:15000,maxCaptureBytesTotal:131072,strictUtf8:true });
          assert.equal(result.exitCode,0); assert.equal(result.signal,null); assert.equal(result.stderr,""); return result.stdout.trim();
        };
        const canonicalBefore: unknown = JSON.parse(await sql("SELECT document::text FROM lmu_authority_domains_v1 WHERE domain_id = 'project/review-ack-before'"));
        assert.ok(canonicalBefore !== null && typeof canonicalBefore === "object" && "head" in canonicalBefore);
        assert.deepEqual(canonicalBefore.head, initialHead, "Dropped authority UPDATE has not switched A");
        const originalBefore = await owner.original(attemptId);
        assert.ok(originalBefore.status === "known" && originalBefore.disposition === "reserved" && originalBefore.receipt === undefined);
        assert.deepEqual(originalBefore.request.candidate, request.candidate);
        const recovered = await owner.reconcile();
        const originalAfter = await owner.original(attemptId);
        assert.ok(originalAfter.status === "known" && originalAfter.receipt?.status === "committed");
        assert.deepEqual(originalAfter.request, originalBefore.request);
        assert.equal(recovered.serving,true); assert.equal(recovered.uncertainMutations,0);
        assert.deepEqual(recovered.head, originalAfter.receipt.head);
        assert.equal(recovered.head.generationId, b.candidate.description.generationId);
        assert.equal(observations.evaluations,2); assert.equal(records.length,2);
        beforeAuthorityWrite = { canonicalBefore, originalBefore, originalAfter, headAfter: recovered.head };
        await writeFile(join(input.root,"ack-before-authority-write.json"),JSON.stringify(beforeAuthorityWrite),{flag:"wx",mode:0o600});
      }
      // Read the canonical original publicly; after-write cases have not reconciled yet.
      const known = await owner.original(attemptId);
      assert.ok(known.status === "known" && known.receipt?.status === "committed");
      assert.equal(known.disposition, "completed");
      assert.deepEqual(known.request.candidate, b.candidate.description);
      assert.deepEqual(known.receipt.previousHead, initialHead);
      assert.equal(known.receipt.head.generationId, b.candidate.description.generationId);
      assert.deepEqual(records.map(record => record.generationId), ["multi-A", "multi-B"]);
      assert.equal(observations.evaluations, 2);
      if (crash) {
        // The committed original exists; the actual caller still has an unknown result.
        // This disposable worker exits before any reconciliation or business invocation.
        assert.equal(waiting.serving, false);
        assert.equal(budget.observed.held, 2);
        const owned = records.map(record => {
          assert.ok(record.file.fd >= 0);
          assert.equal(record.closeAttempts, 0);
          assert.equal(record.releases, 0);
          const identity = fstatSync(record.file.fd, { bigint: true });
          return { generationId: record.generationId, name: basename(record.path),
            device: String(identity.dev), inode: String(identity.ino) };
        });
        await borrowed.stat();
        await writeFile(join(input.root, "ack-crash-witness.json"), JSON.stringify({
          domain, phase, pid: process.pid, scratch: basename(scratch), owned,
          head: known.receipt.head, candidate: b.candidate.description, original: known,
          faultObservation, firstPublication: first.status, serving: waiting.serving,
          uncertainMutations: waiting.uncertainMutations, ownerEpoch: waiting.ownerEpoch, uncertainReplayVerified,
          evaluations: observations.evaluations, receiverCalls, effects: observations.effects,
        }), { flag: "wx", mode: 0o600 });
        process.kill(process.pid, "SIGKILL");
        await new Promise<never>(() => {});
        throw new Error("post-commit-crash-worker-did-not-exit");
      }
      const recoveredPersonal = await personal.begin(consentId, attemptId, personalBasis, {
        start: () => { throw new Error("personal-recovery-must-not-start-update"); },
        original: id => owner.original(id), reconcile: () => owner.reconcile(),
      });
      assert.ok(recoveredPersonal.status === "observed");
      assert.deepEqual(recoveredPersonal.original, known);
      const recovered = owner.inspect();
      assert.equal(recovered.serving, true);
      assert.equal(recovered.uncertainMutations, 0);
      assert.deepEqual(recovered.head, known.receipt.head);
      assert.deepEqual(await owner.original(attemptId), known);
      assert.ok(heldA);
      assert.equal(update.inspect().publication.status, "committed");
      assert.ok(update.inspect().holds.includes("work"));
      const predecessor = records.find(record => record.generationId === "multi-A");
      assert.ok(predecessor && predecessor.file.fd >= 0);
      assert.equal(predecessor.closeAttempts, 0);
      await predecessor.file.stat();
      assert.equal((await update.firstPublication).status, "unknown");
      firstPublicationRemainsUnknown = true;
      const replay = runtime.startUpdate(request);
      assert.ok(replay.status === "replayed");
      assert.equal(replay.handle, update);
      assert.deepEqual(records.map(record => record.generationId), ["multi-A", "multi-B"]);
      assert.equal(observations.evaluations, 2);
    } else {
      assert.deepEqual(owner.inspect().candidate, b.candidate.description);
      assert.deepEqual(records.map(record => record.generationId), ["multi-B"]);
      assert.equal(observations.evaluations, 1);
      assert.equal(receiverCalls, 0);
      assert.equal(observations.effects, 0);
    }
    granted = true;
    const result = await runtime.invoke({ title: "123456789", publish: true });
    assert.deepEqual(result, { status: "returned", generationId: "multi-B",
      value: { finding: "Title length 9 exceeds 5", published: true } });
    assert.equal(receiverCalls, 1);
    assert.equal(observations.effects, 1);
    if (heldA !== undefined) {
      // B has already served useful new work, while A's original file is still open.
      const predecessor = records.find(record => record.generationId === "multi-A");
      assert.ok(predecessor && predecessor.file.fd >= 0);
      assert.equal(predecessor.closeAttempts, 0);
      heldA.release();
      assert.deepEqual(await heldA.outcome, { status: "returned", generationId: "multi-A",
        value: { finding: "Title length 90 exceeds 80", published: false } });
      // The old invocation completed, but its publication was denied by the current receiver.
      assert.equal(receiverCalls, 2);
      assert.equal(observations.effects, 1);
      assert.ok(originalUpdate);
      assert.equal((await originalUpdate.completion).publication.status, "committed");
      assert.equal(predecessor.file.fd, -1);
      assert.equal(predecessor.releases, 1);
      await assert.rejects(predecessor.file.stat(), { code: "EBADF" });
      retainedACompleted = true;
    }
    granted = false;
    const original = await owner.original(attemptId);
    assert.ok(original.status === "known" && original.receipt?.status === "committed");
    if (originalUpdate !== undefined) {
      assert.deepEqual((await originalUpdate.completion).publication, { status: "committed", receipt: original.receipt });
    }
    const state = owner.inspect();
    assert.deepEqual(state.head, original.receipt.head);
    assert.deepEqual(state.candidate, b.candidate.description);
    assert.equal(state.history.attempts, 1);
    assert.equal((await owner.close()).complete, true);
    session = undefined;
    for (const record of records) {
      assert.equal(record.file.fd, -1);
      assert.equal(record.releases, 1);
      assert.equal(record.closeAttempts, 1);
      await assert.rejects(record.file.stat(), { code: "EBADF" });
    }
    assert.equal(budget.observed.held, 0);
    assert.equal(await borrowed.readFile("utf8"), "borrowed project data");
    return { domain, phase, pid: process.pid, personal: { consentId, record: await personal.inspect(consentId),
      trialProfile: "existing-signed-review-owner-policy-TEST", lmu: "existing-postgres-authority" }, head: state.head, candidate: state.candidate,
      history: state.history, ownerEpoch: state.ownerEpoch, original, result, faultObservation, beforeAuthorityWrite,
      firstPublicationRemainsUnknown, uncertainReplayVerified, retainedACompleted, evaluations: observations.evaluations, receiverCalls, effects: observations.effects,
      released: records.length };
  } finally {
    barriers.releaseAll();
    if (heldA !== undefined) await Promise.allSettled([heldA.outcome]);
    try {
      if (session !== undefined) assert.equal((await session.close()).complete, true);
      await store?.close();
    } finally {
      try { await proxy?.close(); } finally { await borrowed.close(); }
    }
    await rm(scratch, { recursive: true });
  }
}

/** Separate durable domains, one disposable process. Desired lock is not the committed head. */
type SharedPhase = "partial" | "missing" | "resume" | "verify";
async function observePartialSharedRollout(input: DurableInput, phase: SharedPhase) {
  const fixture = input.fixture;
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(
    import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const nativeVerifier = createNodeArtifactVerifier({ tools: fixture.tools, stagingRoot: fixture.stagingRoot });
  const evaluated: string[] = [];
  // Preserve the generic evaluate<Value> contract exactly, as in the portable qualification.
  const verifier: NodeArtifactVerifier = { verify: async request => {
    const artifact = await nativeVerifier.verify(request);
    return { ...artifact, evaluate: binding => {
      evaluated.push(artifact.facts.digest); return artifact.evaluate(binding);
    } };
  } };
  const basis = captureProjectBasis({ domainId: "project/shared-review", installationId: "project/shared-installation",
    scope: fixture.initial.expected.scope, target: fixture.initial.expected.target },
  { desiredRevision: "project/desired-1", configurationRevision: "project/config-1", review: { limit: 80 } });
  const { multiB: old } = await selectMultiProjectCandidates(fixture, basis, planner, verifier, "project/shared-quota");
  const desired = await createSharedDependencySelection(fixture, old, planner, verifier).select(
    fixture.sharedUpdate.review.digest, fixture.sharedUpdate.quota.digest);
  assert.deepEqual(old.plan.entries.map(value => value.digest).sort(),
    [fixture.base.digest, fixture.multi.replacement.digest, fixture.multi.quota.digest].sort());
  assert.deepEqual(desired.plan.entries.map(value => value.digest).sort(),
    [fixture.sharedUpdate.base.digest, fixture.sharedUpdate.review.digest, fixture.sharedUpdate.quota.digest].sort());
  assert.deepEqual(evaluated, []);
  const scratch = await mkdtemp(join(input.root, "generation-"));
  const borrowed = await open(join(input.root, "borrowed.txt"), "r");
  const records: NativeReviewRecord[] = [];
  const observations = { evaluations: 0, effects: 0 };
  const budget = createNativeReviewBudget(3);
  let receiverCalls = 0;
  let granted = false;
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  type Session = Awaited<ReturnType<typeof store.open>>;
  const sessions: Session[] = [];
  const close = async () => {
    for (const session of [...sessions].reverse()) {
      assert.equal((await session.close()).complete, true);
      sessions.splice(sessions.indexOf(session), 1);
    }
  };
  const openDomain = async (selection: ProjectSelection | ProjectQuotaSelection, name: string) => {
    const path = join(input.root, name + ".lock");
    const session = await store.open({ domainId: selection.installation.domainId, incarnation: "ef-shared-rollout-v1",
      initial: selection.candidate.description, history, lock: { path, fd: lockDescriptor(path) } });
    sessions.push(session);
    return session;
  };
  const reviewAttempt = "durable-shared-review";
  const quotaAttempt = "durable-shared-quota";
  try {
    const reviewOwner = await openDomain(old.review, "shared-review");
    const quotaOwner = await openDomain(old.quota, "shared-quota");
    // The caller retains both signed selections. Reconstruct only the exact committed
    // closure per domain; the desired lock alone must not authorize reconstruction.
    let activeReview = phase === "partial" ? old.review : desired.review;
    let activeQuota = phase === "verify" ? desired.quota : old.quota;
    let reviewBasis = activeReview.basisId;
    let quotaBasis = activeQuota.basisId;
    const snapshot = async (owner: Session, selected: ProjectSelection | ProjectQuotaSelection, attempt: string, committed: boolean) => {
      const state = owner.inspect();
      const original = await owner.original(attempt);
      assert.deepEqual(state.candidate, selected.candidate.description);
      assert.equal(state.head.generationId, selected.candidate.description.generationId);
      assert.equal(state.history.attempts, committed ? 1 : 0);
      assert.equal(state.uncertainMutations, 0);
      if (committed) {
        assert.ok(original.status === "known" && original.receipt?.status === "committed");
        assert.equal(original.disposition, "completed");
        assert.deepEqual(original.request.candidate, state.candidate);
        assert.deepEqual(original.receipt.head, state.head);
        assert.equal(original.request.domainId, selected.installation.domainId);
      } else assert.deepEqual(original, { status: "unknown" });
      return { head: state.head, candidate: state.candidate, history: state.history, ownerEpoch: state.ownerEpoch,
        original, digests: selected.selectedArtifacts.map(value => value.entry.digest).sort() };
    };
    const initialReview = await snapshot(reviewOwner, activeReview, reviewAttempt, phase !== "partial");
    const initialQuota = await snapshot(quotaOwner, activeQuota, quotaAttempt, phase === "verify");
    const environment: ProjectReviewEnvironment = { directory: scratch, borrowed, records, observations, budget, beforeInvoke: async () => {} };
    const reviewSelections = new Map([old.review, desired.review].map(value => [value.candidate.description.generationId, value]));
    const quotaSelections = new Map([old.quota, desired.quota].map(value => [value.candidate.description.generationId, value]));
    const reviewPorts = createProjectReviewPorts(description => phase === "missing" ? old.review : reviewSelections.get(description.generationId), {
      isCurrent: basisId => reviewOwner.inspect().enabled && reviewBasis === basisId,
      receive: (candidate, finding) => {
        receiverCalls++;
        const state = reviewOwner.inspect();
        if (!granted || !state.enabled || !state.serving || !sameProjectCandidate(candidate, state.candidate)) return false;
        assert.equal(finding, phase === "partial" ? "Title length 7 exceeds 6" : "Title length 8 exceeds 6");
        observations.effects++;
        return true;
      },
    }, environment);
    const quotaPorts = createProjectQuotaPorts(description => quotaSelections.get(description.generationId),
      { isCurrent: basisId => quotaOwner.inspect().enabled && quotaBasis === basisId }, environment);
    if (phase === "missing") {
      const checks: ReturnType<typeof reviewPorts.compatibility.check>[] = [];
      const compatibility = { check: (input: Parameters<typeof reviewPorts.compatibility.check>[0]) => {
        const result = reviewPorts.compatibility.check(input); checks.push(result); return result;
      } };
      await assert.rejects(reviewOwner.attach({ ...reviewPorts, compatibility, limits }), /reconstruction or attachment failed/u);
      assert.deepEqual(checks, [{ status: "refused", reason: "unselected-project-candidate" }]);
      assert.equal(reviewOwner.inspect().serving, false);
      assert.deepEqual(reviewOwner.inspect().head, initialReview.head);
      assert.deepEqual(quotaOwner.inspect().head, initialQuota.head);
      assert.deepEqual(evaluated, []);
      assert.equal(records.length, 0);
      await close();
      return { domain: "shared", phase, pid: process.pid, review: initialReview, quota: initialQuota,
        missingRefused: true, evaluations: evaluated, receiverCalls, effects: observations.effects, released: 0 };
    }
    const review = await reviewOwner.attach({ ...reviewPorts, limits });
    const quota = await quotaOwner.attach({ ...quotaPorts, limits });
    assert.ok(review.status === "attached" && quota.status === "attached");
    assert.deepEqual(evaluated, [activeReview.candidate.artifact.facts.digest, activeQuota.candidate.artifact.facts.digest]);
    // No evaluation of the inert base, no replay of any business operation on reconstruction.
    assert.equal(receiverCalls, 0);
    assert.equal(observations.effects, 0);
    const expectedReview = () => ({ status: "returned", generationId: activeReview.candidate.description.generationId,
      value: { finding: activeReview === old.review ? "Title length 9 exceeds 5" : "Title length 9 exceeds 6", published: false } });
    const expectedQuota = () => ({ status: "returned", generationId: activeQuota.candidate.description.generationId,
      value: { allowed: true, free: 1 } });
    const useful = async () => {
      const reviewResult = await review.runtime.invoke({ title: "123456789" });
      const quotaResult = await quota.runtime.invoke({ queue: "review", occupied: 7 });
      assert.deepEqual(reviewResult, expectedReview());
      assert.deepEqual(quotaResult, expectedQuota());
      return { reviewResult, quotaResult };
    };
    await useful();
    const commit = async <Args extends readonly unknown[], R>(owner: Session, runtime: UpdateRuntime<Args, R>,
      attempt: string, selection: ProjectSelection | ProjectQuotaSelection) => {
      const before = owner.inspect().head;
      const update = start(runtime, attempt, selection.candidate.description);
      const first = await update.firstPublication;
      assert.ok(first.status === "committed");
      assert.deepEqual(first.receipt.previousHead, before);
      assert.deepEqual(first.receipt.request.candidate, selection.candidate.description);
      assert.deepEqual((await update.completion).publication, first);
    };
    if (phase === "partial") {
      assert.equal(await reviewOwner.invalidateBasis(), "applied");
      reviewBasis = desired.review.basisId;
      await commit(reviewOwner, review.runtime, reviewAttempt, desired.review);
      activeReview = desired.review;
      assert.deepEqual(await snapshot(quotaOwner, old.quota, quotaAttempt, false), initialQuota);
      granted = true;
      assert.deepEqual(await review.runtime.invoke({ title: "1234567", publish: true }),
        { status: "returned", generationId: "shared-review-C", value: { finding: "Title length 7 exceeds 6", published: true } });
    } else if (phase === "resume") {
      // Only the Quota successor remains. The old Quota closure already served useful work.
      assert.equal(await quotaOwner.invalidateBasis(), "applied");
      quotaBasis = desired.quota.basisId;
      await commit(quotaOwner, quota.runtime, quotaAttempt, desired.quota);
      activeQuota = desired.quota;
      assert.deepEqual(await snapshot(reviewOwner, desired.review, reviewAttempt, true), initialReview);
      granted = true;
      assert.deepEqual(await review.runtime.invoke({ title: "12345678", publish: true }),
        { status: "returned", generationId: "shared-review-C", value: { finding: "Title length 8 exceeds 6", published: true } });
    }
    const result = await useful();
    const reviewState = await snapshot(reviewOwner, activeReview, reviewAttempt, true);
    const quotaState = await snapshot(quotaOwner, activeQuota, quotaAttempt, phase !== "partial");
    const expectedEvaluations = phase === "partial"
      ? [fixture.multi.replacement.digest, fixture.multi.quota.digest, fixture.sharedUpdate.review.digest]
      : phase === "resume" ? [fixture.sharedUpdate.review.digest, fixture.multi.quota.digest, fixture.sharedUpdate.quota.digest]
        : [fixture.sharedUpdate.review.digest, fixture.sharedUpdate.quota.digest];
    assert.deepEqual(evaluated, expectedEvaluations);
    assert.equal(observations.evaluations, expectedEvaluations.length);
    assert.equal(receiverCalls, phase === "verify" ? 0 : 1);
    assert.equal(observations.effects, receiverCalls);
    const evidence = { domain: "shared", phase, pid: process.pid, review: reviewState, quota: quotaState,
      beforeReview: initialReview, beforeQuota: initialQuota, result, evaluations: evaluated, receiverCalls,
      effects: observations.effects, oldLock: old.plan.entries, desiredLock: desired.plan.entries };
    if (phase === "partial") {
      // Real process death between independent publications. Do not claim that a
      // dead process ran its finalizers; retain only the actual open markers.
      assert.equal(budget.observed.held, 2);
      assert.equal(records[0]!.file.fd, -1);
      assert.equal(records[0]!.releases, 1);
      const owned = records.filter(record => record.file.fd >= 0).map(record => {
        assert.equal(record.closeAttempts, 0); assert.equal(record.releases, 0);
        const identity = fstatSync(record.file.fd, { bigint: true });
        return { generationId: record.generationId, name: basename(record.path),
          device: String(identity.dev), inode: String(identity.ino) };
      });
      assert.deepEqual(owned.map(value => value.generationId).sort(), ["quota-A", "shared-review-C"]);
      await rm(records[0]!.path);
      await borrowed.stat();
      await writeFile(join(input.root, "partial-shared-rollout.json"), JSON.stringify({ ...evidence, scratch: basename(scratch), owned }),
        { flag: "wx", mode: 0o600 });
      process.kill(process.pid, "SIGKILL");
      await new Promise<never>(() => {});
      throw new Error("partial-shared-worker-did-not-exit");
    }
    await close();
    for (const record of records) {
      assert.equal(record.file.fd, -1); assert.equal(record.releases, 1); assert.equal(record.closeAttempts, 1);
      await assert.rejects(record.file.stat(), { code: "EBADF" });
    }
    assert.equal(budget.observed.held, 0);
    assert.equal(await borrowed.readFile("utf8"), "borrowed project data");
    return { ...evidence, released: records.length, peakOwned: budget.observed.peak };
  } finally {
    try { await close(); await store.close(); }
    finally { await borrowed.close(); }
    await rm(scratch, { recursive: true });
  }
}

const input = JSON.parse(await readFile(process.argv[2]!, "utf8")) as DurableInput;
const command = process.argv[3];
if (command === "install") {
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  try { await store.install(); } finally { await store.close(); }
  const personalPolicy = await observePersonalTitlePolicyControls(input.socket, input.postgresBin);
  console.log(JSON.stringify({ installed: true, pid: process.pid, personalPolicy, cleanupProjection: assertProjectCleanupProjection() }));
} else if (command === "shared") {
  const phase = process.argv[4];
  assert.ok(phase === "partial" || phase === "missing" || phase === "resume" || phase === "verify");
  console.log(JSON.stringify(await observePartialSharedRollout(input, phase)));
} else if (command === "personal-before" || command === "personal-after") {
  const phase = process.argv[4];
  assert.ok(phase === "personal-revoke-before" || phase === "personal-revoke-after" || phase === "personal-revoke-restart");
  console.log(JSON.stringify(await observeLostAcknowledgement(input, phase)));
} else if (command === "personal-reserve") {
  const phase = process.argv[4];
  assert.ok(phase === "personal-reserve-crash" || phase === "personal-reserve-restart");
  console.log(JSON.stringify(await observeLostAcknowledgement(input, phase)));
} else if (command === "ack" || command === "ack-crash" || command === "ack-before") {
  const phase = process.argv[4];
  assert.ok(command === "ack-before" ? phase === "ack-before-update" : command === "ack" ? phase === "ack-update" || phase === "ack-restart" :
    phase === "ack-crash-update" || phase === "ack-crash-restart");
  assert.ok(phase === "ack-before-update" || phase === "ack-update" || phase === "ack-restart" || phase === "ack-crash-update" || phase === "ack-crash-restart");
  console.log(JSON.stringify(await observeLostAcknowledgement(input, phase)));
} else {
  const phase = process.argv[4];
  assert.ok(command === "review" || command === "quota");
  assert.ok(phase === "seed" || phase === "missing" || phase === "crash-before" || phase === "restart" ||
    phase === "verify-rollback" || phase === "verify-disabled");
  console.log(JSON.stringify(await observe(input, command, phase)));
}
