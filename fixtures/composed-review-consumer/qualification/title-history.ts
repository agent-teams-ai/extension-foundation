import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fstatSync, readdirSync, statSync } from "node:fs";
import { open, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { openPostgresAuthorityStore } from "live-module-updates/postgres";
import type { CandidateDescription, UpdateRequest } from "live-module-updates";
import { selectWasmTitleChain, createTitleChainPorts, type ExecuteTitleArtifact, type TitleChainSelection } from "../chain-wasm-consumer.js";
import { captureProjectBasis } from "../project-selection.js";
import { createProjectAuthority, sameProjectCandidate } from "../project-authority.js";
import { createProjectTitleHost, readProjectCleanupReport } from "../project-host.js";
import { createTitleAuthoringRuntime } from "./title-authoring-driver.js";
import { executeTitleRule } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import type { IsolatedTitleInputs, SerializedTitleArtifact } from "../../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
import { createPersonalTitlePolicy, personalTitleBasisKey, type PersonalTitleBasis } from "./personal-title-policy.js";
import { assertProjectCleanupProjection } from "./project-cleanup-controls.js";
import { observeTitleRecovery } from "./title-recovery.js";

export interface TitleHistoryInput { readonly title: IsolatedTitleInputs; readonly socket: string; readonly bin: string; readonly root: string; readonly byteLimit?: number }
export type TitleHistoryPhase = "seed" | "restart" | "byte-calibrate" | "byte-seed" | "byte-restart";
const limits = { maxAttempts: 2, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 };
const description = ({ generationId: _generationId, ...value }: CandidateDescription) => value;
const digest = (value: Uint8Array) => `sha256:${createHash("sha256").update(value).digest("hex")}` as const;
interface Checkpoint { readonly first: UpdateRequest; readonly last: UpdateRequest; readonly personal: PersonalTitleBasis;
  readonly firstConsent: string; readonly head: unknown; readonly firstReceipt: unknown; readonly planDigests: readonly string[] }

function lockDescriptor(path: string): number {
  const expected = statSync(path, { bigint: true });
  const matches = readdirSync("/proc/self/fd").map(Number).filter(fd => {
    try { const found = fstatSync(fd, { bigint: true }); return found.dev === expected.dev && found.ino === expected.ino; }
    catch (cause) { if (cause instanceof Error && "code" in cause && cause.code === "EBADF") return false; throw cause; }
  });
  assert.equal(matches.length, 1); return matches[0]!;
}

/** Fresh schema2 TEST domain only. No old authority row is rewritten or downgraded. */
export async function observeTitleHistory(input: TitleHistoryInput, phase: TitleHistoryPhase) {
  assertProjectCleanupProjection();
  const restarting = phase === "restart" || phase === "byte-restart";
  const byteProfile = phase.startsWith("byte-"); const calibrating = phase === "byte-calibrate";
  const domain = byteProfile ? calibrating ? "TEST/title-byte-probe" : "TEST/title-byte-check" : "TEST/title-recent-history";
  let maxBytes = 32768;
  if (byteProfile && !calibrating) { assert.ok(typeof input.byteLimit === "number" && Number.isSafeInteger(input.byteLimit) && input.byteLimit > 0); maxBytes = input.byteLimit; }
  const history = { retention: "recent" as const, maxAttempts: byteProfile ? 8 : 3, maxBytes };
  const installation = { domainId: domain, installationId: "TEST/title-history-installation",
    scope: "example/publishing", target: "wasm32/extism-v1" };
  const basis = captureProjectBasis(installation, { desiredRevision: "TEST/history-desired-1", configurationRevision: "TEST/history-config-1" });
  const requests = (values: readonly SerializedTitleArtifact[]) => values.map(({ signatureBytes, ...value }) => ({ ...value, signatureBundle: Uint8Array.from(signatureBytes) }));
  const select = (artifacts: readonly SerializedTitleArtifact[], generationId: string) => selectWasmTitleChain({ basis, generationId,
    tools: input.title.tools, stagingRoot: input.title.stagingRoot, artifacts: requests(artifacts), currentBasis: () => basis.basisId, includeBuiltin: false });
  const initial = await select(input.title.initial, "TEST/history-initial");
  const replacement = await select(input.title.replacement, "TEST/history-replacement");
  const runtimeContext = await createTitleAuthoringRuntime(input.title);
  let nativeCalls = 0;
  let preparations = 0;
  const execute: ExecuteTitleArtifact = async (artifact, title, signal) => {
    const bytes = artifact.copyModule(); const moduleDigest = digest(bytes);
    assert.equal(artifact.facts.files.find(file => file.kind === "module" && file.path === artifact.facts.entry)?.digest, moduleDigest);
    nativeCalls++;
    const result = await executeTitleRule(runtimeContext, { bytes, digest: moduleDigest }, title, signal);
    assert.ok(result.status === "returned"); return result.result;
  };
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  let session: Awaited<ReturnType<typeof store.create>> | undefined;
  try {
    const name = byteProfile ? calibrating ? "title-byte-probe" : "title-byte-check" : "title-history";
    const checkpointPath = join(input.root, name + "-checkpoint.json");
    const options = { domainId: installation.domainId, incarnation: byteProfile ? "TEST/title-byte-v1" : "TEST/title-recent-v1", initial: initial.candidate.description,
      history, lock: { path: join(input.root, name + ".lock"), fd: lockDescriptor(join(input.root, name + ".lock")) } };
    if (!restarting) await store.install();
    session = await (!restarting ? store.create(options) : store.openExisting(options));
    const owner = session;
    const selections = new Map<string, TitleChainSelection>();
    const mapped = (selection: TitleChainSelection, candidate: CandidateDescription) => {
      assert.deepEqual(description(candidate), description(selection.candidate.description));
      const value = Object.freeze({ ...selection, candidate: Object.freeze({ description: candidate }) });
      selections.set(candidate.generationId, value); return value;
    };
    mapped(initial, initial.candidate.description);
    if (restarting) mapped(initial, owner.inspect().candidate);
    const ports = createTitleChainPorts(candidate => selections.get(candidate.generationId), {
      isCurrent: id => id === basis.basisId && owner.inspect().enabled,
      mayInvoke: (candidate, signal) => !signal.aborted && owner.inspect().enabled && sameProjectCandidate(candidate, owner.inspect().candidate),
      executionRevision: () => "TEST/history-grant-1", mayContinue: (_candidate, signal) => !signal.aborted && owner.inspect().enabled,
    }, execute);
    const attached = await owner.attach({ ...ports, preparation: { open: context => { preparations++; return ports.preparation.open(context); } }, limits });
    assert.ok(attached.status === "attached"); const runtime = attached.runtime;
    const personalBasis = (selection: TitleChainSelection): PersonalTitleBasis => Object.freeze({ user: "TEST/user", workspace: "TEST/workspace",
      installation: installation.installationId, domainId: installation.domainId,
      artifacts: Object.freeze(selection.plan.entries.map(entry => entry.digest).sort()), policyRevision: "TEST/history-policy-1",
      configurationRevision: basis.configuration.configurationRevision, authorityRevision: "TEST/history-grant-1",
      permission: "personal-title/button/self", candidate: description(selection.candidate.description) });
    const actualCurrent = selections.get(owner.inspect().candidate.generationId);
    assert.ok(actualCurrent);
    let currentPersonal = personalBasis(actualCurrent);
    const policy = createPersonalTitlePolicy({ socket: input.socket, bin: input.bin, current: () => currentPersonal });
    await policy.install();
    const bound = () => {
      const state = owner.inspect();
      assert.ok(state.history.attempts <= history.maxAttempts); assert.ok(state.history.reservedBytes <= history.maxBytes);
      assert.ok(runtime.inspect().attempts.length <= limits.maxAttempts);
      return state;
    };
    let checkpoint: Checkpoint;
    const observations: unknown[] = [];
    if (!restarting) {
      let first: UpdateRequest | undefined; let last: UpdateRequest | undefined; let firstReceipt: unknown;
      let firstPersonal: PersonalTitleBasis | undefined;
      for (let index = 0; index < (byteProfile ? 2 : 6); index++) {
        // Four same-byte updates prune the original; replacement and rollback
        // then require new intents, never reuse an old generation.
        const selected = !byteProfile && index === 4 ? replacement : initial;
        const intent = owner.createIntent(description(selected.candidate.description));
        const candidate = mapped(selected, intent.candidate);
        currentPersonal = personalBasis(candidate);
        const consent = domain + "/consent-" + index;
        const trialOwner = createProjectAuthority(candidate);
        const trialPorts = createTitleChainPorts(value => sameProjectCandidate(value, candidate.candidate.description) ? candidate : undefined,
          { isCurrent: trialOwner.isCurrent, mayInvoke: (_value, signal) => !signal.aborted,
            executionRevision: () => "TEST/history-trial", mayContinue: (_value, signal) => !signal.aborted }, execute);
        const trial = createProjectTitleHost({ initial: candidate, authority: trialOwner.authority, ...trialPorts });
        try {
          assert.equal(await policy.trial(consent, currentPersonal, async () => {
            const trialRuntime = await trial.start();
            const observed = await trialRuntime.invoke("Empty title", new AbortController().signal);
            assert.deepEqual(observed, { status: "returned", generationId: intent.candidate.generationId, value: [] });
            const close = readProjectCleanupReport(await trial.close());
            return { successful: true, cleanupComplete: close.complete && close.settled && close.debts.length === 0 };
          }), true);
        } finally { const close = readProjectCleanupReport(await trial.close()); assert.ok(close.complete && close.settled && close.debts.length === 0); }
        assert.equal(await policy.confirm(consent, currentPersonal), true);
        const admitted = await policy.begin(consent, intent.attemptId, currentPersonal, {
          start: () => runtime.startUpdate(intent), original: id => owner.original(id), reconcile: () => owner.reconcile(),
        });
        assert.ok(admitted.status === "started" && admitted.result.status === "started");
        const completion = await admitted.result.handle.completion;
        assert.equal(completion.publication.status, "committed");
        if (index === 0) { first = intent; firstReceipt = completion.publication; firstPersonal = structuredClone(currentPersonal); }
        last = intent;
        assert.deepEqual(bound().candidate, intent.candidate);
        if (index === 3) assert.deepEqual(await owner.original(first!.attemptId), { status: "unknown" });
        observations.push({ index, attempt: intent.attemptId, generation: intent.candidate.generationId,
          planId: intent.candidate.closureId, digests: currentPersonal.artifacts, head: owner.inspect().head, history: owner.inspect().history });
      }
      assert.ok(first && last && firstPersonal);
      checkpoint = { first, last, personal: firstPersonal, firstConsent: domain + "/consent-0",
        head: owner.inspect().head, firstReceipt, planDigests: initial.plan.entries.map(entry => entry.digest).sort() };
      const file = await open(checkpointPath, "wx", 0o600);
      try { await file.writeFile(JSON.stringify(checkpoint)); await file.sync(); } finally { await file.close(); }
    } else checkpoint = JSON.parse(await readFile(checkpointPath, "utf8")) as Checkpoint;
    if (calibrating) {
      assert.equal((await owner.original(checkpoint.first.attemptId)).status, "known");
      const state = bound();
      assert.equal(state.history.attempts, 2);
      assert.equal((await owner.close()).complete, true); session = undefined;
      return { profile: "title-rule-integration-v1/byte-calibration", phase, pid: process.pid, history,
        head: state.head, candidate: state.candidate, first: checkpoint.first, last: checkpoint.last,
        observations, preparations, nativeCalls, cleanupComplete: true };
    }
    assert.deepEqual(owner.inspect().head, checkpoint.head);
    assert.deepEqual(owner.inspect().candidate, checkpoint.last.candidate);
    assert.deepEqual(checkpoint.planDigests, initial.plan.entries.map(entry => entry.digest).sort());
    assert.deepEqual(await owner.original(checkpoint.first.attemptId), { status: "unknown" });
    const spent = await policy.inspect(checkpoint.firstConsent);
    assert.equal(spent?.attempt, checkpoint.first.attemptId);
    assert.equal(spent?.basis, personalTitleBasisKey(checkpoint.personal), "Cold restart retains the exact original consent tuple");
    const before = { preparations, nativeCalls, head: owner.inspect().head };
    const originalStart = runtime.startUpdate(checkpoint.first);
    let staleAttemptObservation: "original-handle-replayed" | "stale-intent-refused";
    if (phase === "byte-seed") {
      // Durable pruning does not discard a still-retained ordinary runtime handle.
      // Two updates retain that handle; replay observes its original publication
      // without retrying. A cold process below must instead reject the old intent.
      assert.ok(originalStart.status === "replayed");
      assert.equal(originalStart.handle.attemptId, checkpoint.first.attemptId);
      const originalCompletion = await originalStart.handle.completion;
      assert.equal(originalCompletion.settled, true);
      assert.deepEqual(originalCompletion.publication, checkpoint.firstReceipt);
      assert.deepEqual(originalCompletion.candidate, checkpoint.first.candidate);
      staleAttemptObservation = "original-handle-replayed";
    } else {
      assert.deepEqual(originalStart, { status: "refused", reason: "stale-intent" });
      staleAttemptObservation = "stale-intent-refused";
    }
    let repeatedEffects = 0;
    const observed = await policy.begin(checkpoint.firstConsent, checkpoint.first.attemptId, checkpoint.personal, {
      start: () => { repeatedEffects++; return runtime.startUpdate(checkpoint.first); },
      original: id => owner.original(id), reconcile: () => owner.reconcile(),
    });
    if (personalTitleBasisKey(currentPersonal) === personalTitleBasisKey(checkpoint.personal))
      assert.deepEqual(observed, { status: "observed", original: { status: "unknown" } });
    else assert.deepEqual(observed, { status: "refused", reason: "stale-basis" });
    assert.equal(repeatedEffects, 0); assert.equal(preparations, before.preparations); assert.equal(nativeCalls, before.nativeCalls);
    assert.deepEqual(owner.inspect().head, before.head);
    const useful = await runtime.invoke("Empty title", new AbortController().signal);
    assert.deepEqual(useful, { status: "returned", generationId: checkpoint.last.candidate.generationId, value: [] });
    const state = bound();
    assert.deepEqual(await readdir(join(input.title.cleanupJournalRoot, "pending")), []);
    assert.equal((await owner.close()).complete, true); session = undefined;
    return { profile: "title-rule-integration-v1/recent-history", phase, pid: process.pid, history,
      head: state.head, candidate: state.candidate, oldOriginal: { status: "unknown" }, first: checkpoint.first,
      last: checkpoint.last, planDigests: checkpoint.planDigests, personalAttempt: checkpoint.first.attemptId,
      spentConsentObservation: observed.status, staleAttemptObservation,
      repeatedEffects, preparations, nativeCalls, useful, observations, cleanupComplete: true,
      exercisedBudget: byteProfile ? "byte-pressure; count limit not reached" : "count-pressure" };
  } finally {
    try { if (session !== undefined) assert.equal((await session.close()).complete, true); }
    finally { await store.close(); }
  }
}

if (import.meta.main) {
  const input = JSON.parse(await readFile(process.argv[2]!, "utf8")) as TitleHistoryInput;
  const phase = process.argv[3];
  if (phase === "recovery-seed" || phase === "recovery-restart" || phase === "recovery-fresh" || phase === "recovery-corrupt" || phase === "recovery-incompatible") {
    const observed = await observeTitleRecovery(input, phase, lockDescriptor(join(input.root, "title-recovery.lock")));
    if ("processLossRequired" in observed && observed.processLossRequired) {
      const diagnostic = await open(join(input.root, phase + "-process-loss.json"), "wx", 0o600);
      try { await diagnostic.writeFile(JSON.stringify(observed)); await diagnostic.sync(); } finally { await diagnostic.close(); }
      process.kill(process.pid, "SIGKILL");
      throw new Error("Expected owned corrupt-state worker process loss");
    }
    console.log(JSON.stringify(observed));
  }
  else {
    assert.ok(phase === "seed" || phase === "restart" || phase === "byte-calibrate" || phase === "byte-seed" || phase === "byte-restart");
    console.log(JSON.stringify(await observeTitleHistory(input, phase)));
  }
}
