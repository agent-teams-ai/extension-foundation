import assert from "node:assert/strict";
import { fstatSync, readdirSync, statSync } from "node:fs";
import { mkdtemp, open, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createArtifactPlanner } from "@extension-foundation/artifact-planner";
import { createNodeArtifactVerifier } from "@extension-foundation/node-artifact";
import { openPostgresAuthorityStore } from "live-module-updates/postgres";
import type { CandidateDescription, UpdateHandle, UpdateRuntime } from "live-module-updates";
import { captureProjectBasis, createProjectQuotaPorts, createProjectReviewPorts, sameProjectCandidate,
  createNativeReviewBudget, invocationBarriers, type NativeReviewRecord, type ProjectReviewEnvironment, type ProjectSelection } from "./project-entry.js";
import { selectMultiProjectCandidates, type ProjectReviewInputs } from "./project-consumer.js";

interface DurableInput {
  readonly fixture: ProjectReviewInputs;
  readonly socket: string;
  readonly root: string;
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

const input = JSON.parse(await readFile(process.argv[2]!, "utf8")) as DurableInput;
const command = process.argv[3];
if (command === "install") {
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  try { await store.install(); } finally { await store.close(); }
  console.log(JSON.stringify({ installed: true, pid: process.pid }));
} else {
  const phase = process.argv[4];
  assert.ok(command === "review" || command === "quota");
  assert.ok(phase === "seed" || phase === "missing" || phase === "crash-before" || phase === "restart" ||
    phase === "verify-rollback" || phase === "verify-disabled");
  console.log(JSON.stringify(await observe(input, command, phase)));
}
