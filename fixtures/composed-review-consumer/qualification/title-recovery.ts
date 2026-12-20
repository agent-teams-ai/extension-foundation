import assert from "node:assert/strict";
import { open, readFile } from "node:fs/promises";
import { join } from "node:path";
import { openPostgresAuthorityStore } from "live-module-updates/postgres";
import type { CandidateDescription, UpdateRequest } from "live-module-updates";
import { selectWasmTitleChain, createTitleChainPorts, type ExecuteTitleArtifact } from "../chain-wasm-consumer.js";
import { captureProjectBasis } from "../project-selection.js";
import { createProjectAuthority, sameProjectCandidate } from "../project-authority.js";
import { createProjectTitleHost, readProjectCleanupReport } from "../project-host.js";
import { createTitleAuthoringRuntime } from "./title-authoring-driver.js";
import { executeTitleRule } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import { createPersonalTitlePolicy, type PersonalTitleBasis } from "./personal-title-policy.js";
import type { IsolatedTitleInputs } from "../../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
import { installSyntheticTitleFiles, inspectSyntheticTitleFiles, requestSyntheticTitleRemoval, recoverSyntheticTitleRemoval } from "./title-installation-removal.js";
import { assertSyntheticTitleRemovalControls } from "./title-installation-removal-controls.js";

export type TitleRecoveryPhase = "recovery-seed" | "recovery-restart" | "recovery-fresh" | "recovery-corrupt" | "recovery-incompatible";
export interface TitleRecoveryInput { readonly title: IsolatedTitleInputs; readonly socket: string; readonly bin: string; readonly root: string }
const description = ({ generationId: _generationId, ...value }: CandidateDescription) => value;
const limits = { maxAttempts: 2, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 };
const domainFor = (phase: TitleRecoveryPhase) => phase === "recovery-fresh" ? "TEST/title-recovery-new" :
  phase === "recovery-corrupt" ? "TEST/title-recovery-corrupt" : phase === "recovery-incompatible" ? "TEST/title-recovery-incompatible" : "TEST/title-recovery-old";
interface SavedClick { readonly basis: PersonalTitleBasis; readonly intent: UpdateRequest; readonly consent: string }

/** TEST-only assembly helper. Caller owns the returned session and store; no attach or guest call occurs here. */
export async function openTitleRecoveryOwner(input: TitleRecoveryInput, request: {
  readonly domainId: string; readonly installationId: string; readonly incarnation: string;
  readonly lockPath: string; readonly fd: number; readonly mode: "create" | "openExisting";
}) {
  const installation = { domainId: request.domainId, installationId: request.installationId,
    scope: "example/publishing", target: "wasm32/extism-v1" };
  const basis = captureProjectBasis(installation, { desiredRevision: "TEST/recovery-desired-1", configurationRevision: "TEST/recovery-config-1" });
  const selected = await selectWasmTitleChain({ basis, generationId: "TEST/recovery-initial", tools: input.title.tools,
    stagingRoot: input.title.stagingRoot, currentBasis: () => basis.basisId, includeBuiltin: false,
    artifacts: input.title.initial.map(({ signatureBytes, ...value }) => ({ ...value, signatureBundle: Uint8Array.from(signatureBytes) })) });
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  try {
    const options = { domainId: request.domainId, incarnation: request.incarnation, initial: selected.candidate.description,
      history: { retention: "recent" as const, maxAttempts: 3, maxBytes: 32768 }, lock: { path: request.lockPath, fd: request.fd } };
    const owner = await (request.mode === "create" ? store.create(options) : store.openExisting(options));
    return { store, owner, selected, basis, installation };
  } catch (cause) {
    try { await store.close(); } catch (cleanup) {
      throw new AggregateError([cause, cleanup], "TEST authority acquisition failed and store close remains unresolved");
    }
    throw cause;
  }
}

/** Private TEST recovery controls; physical removal owns only synthetic installation files. */
export async function observeTitleRecovery(input: TitleRecoveryInput, phase: TitleRecoveryPhase, fd: number) {
  const domain = domainFor(phase);
  const fresh = phase === "recovery-fresh";
  const installation = { domainId: domain, installationId: fresh ? "TEST/title-recovery-installation-new" : "TEST/title-recovery-installation-old",
    scope: "example/publishing", target: "wasm32/extism-v1" };
  const basis = captureProjectBasis(installation, { desiredRevision: "TEST/recovery-desired-1", configurationRevision: "TEST/recovery-config-1" });
  const selected = await selectWasmTitleChain({ basis, generationId: "TEST/recovery-initial", tools: input.title.tools,
    stagingRoot: input.title.stagingRoot, currentBasis: () => basis.basisId, includeBuiltin: false,
    artifacts: input.title.initial.map(({ signatureBytes, ...value }) => ({ ...value, signatureBundle: Uint8Array.from(signatureBytes) })) });
  const history = { retention: "recent" as const, maxAttempts: 3, maxBytes: 32768 };
  const options = (domainId: string) => ({ domainId, incarnation: "TEST/title-recovery-v1", initial: selected.candidate.description,
    history, lock: { path: join(input.root, "title-recovery.lock"), fd } });
  const store = await openPostgresAuthorityStore({ host: input.socket, database: "postgres", user: "ef_owner" });
  let owner: Awaited<ReturnType<typeof store.create>> | undefined;
  let unresolvedFaultAcquisition = false;
  let primaryFailure: unknown;
  let failed = false;
  let preparations = 0; let nativeCalls = 0; let titleReads = 0; let effects = 0;
  const checkpoint = join(input.root, "title-recovery-click.json");
  try {
    if (phase === "recovery-corrupt" || phase === "recovery-incompatible") {
      let failure: unknown;
      try { owner = await store.openExisting(options(domain)); } catch (cause) { failure = cause; }
      assert.equal(owner, undefined, "Corrupt or incompatible authority state must not become a Host");
      assert.ok(failure instanceof Error);
      const errors: string[] = [];
      for (let cause: unknown = failure; cause instanceof Error && errors.length < 8; cause = cause.cause)
        errors.push(cause.message.slice(0, 512));
      assert.ok(errors.includes(phase === "recovery-corrupt" ? "Invalid candidate description" : "Unsupported durable authority schema"),
        "Storage refusal must identify the injected fault, not an unrelated outage");
      let closeFailure: unknown;
      try { await store.close(); } catch (cause) { closeFailure = cause; }
      assert.ok(closeFailure instanceof Error);
      assert.equal(closeFailure.message, "The PostgreSQL store still owns domain sessions");
      // This public profile retains unresolved acquisition after generic storage
      // faults. Preserve both failures and require physical worker process loss;
      // no Host exists to close and no clean store close is claimed.
      unresolvedFaultAcquisition = true;
      return { phase, pid: process.pid, refused: true, errors,
        closeError: closeFailure.message, processLossRequired: true,
        preparations, nativeCalls, titleReads, effects, fallbackCreated: false, cleanupComplete: false };
    }
    if (phase === "recovery-seed") {
      await store.install();
      // Independent genuine domains later receive explicit retained storage faults.
      for (const id of ["TEST/title-recovery-corrupt", "TEST/title-recovery-incompatible"]) {
        const control = await store.create(options(id));
        assert.equal((await control.close()).complete, true);
      }
    }
    owner = await (phase === "recovery-seed" || fresh ? store.create(options(domain)) : store.openExisting(options(domain)));
    const session = owner;
    const context = await createTitleAuthoringRuntime(input.title);
    const execute: ExecuteTitleArtifact = async (artifact, title, signal) => {
      nativeCalls++;
      const result = await executeTitleRule(context, { bytes: artifact.copyModule(), digest: artifact.facts.files.find(file =>
        file.kind === "module" && file.path === artifact.facts.entry)!.digest }, title, signal);
      assert.ok(result.status === "returned"); return result.result;
    };
    const ports = createTitleChainPorts(candidate => sameProjectCandidate(candidate, selected.candidate.description) ? selected : undefined,
      { isCurrent: id => id === basis.basisId && session.inspect().enabled,
        mayInvoke: (candidate, signal) => !signal.aborted && session.inspect().enabled && sameProjectCandidate(candidate, session.inspect().candidate),
        executionRevision: () => "TEST/recovery-grant-1", mayContinue: (_candidate, signal) => !signal.aborted && session.inspect().enabled }, execute);
    const attached = await session.attach({ ...ports, preparation: { open: value => { preparations++; return ports.preparation.open(value); } }, limits });
    let current: PersonalTitleBasis = { user: "TEST/user", workspace: "TEST/workspace", installation: installation.installationId,
      domainId: domain, artifacts: selected.plan.entries.map(entry => entry.digest).sort(), policyRevision: "TEST/recovery-policy-1",
      configurationRevision: basis.configuration.configurationRevision, authorityRevision: "TEST/recovery-grant-1",
      permission: "personal-title/button/self", candidate: description(selected.candidate.description) };
    const policy = createPersonalTitlePolicy({ socket: input.socket, bin: input.bin, current: () => current });
    await policy.install();
    const fileIdentity = { installation: installation.installationId, domainId: domain };
    if (phase === "recovery-seed" || fresh) await installSyntheticTitleFiles(input.root, fileIdentity);
    if (phase === "recovery-seed") {
      assert.ok(attached.status === "attached");
      const removalControls = await assertSyntheticTitleRemovalControls(join(input.root, "removal-negative-controls"));
      const consent = "TEST/title-recovery-old/consent";
      const trialAuthority = createProjectAuthority(selected);
      const trialPorts = createTitleChainPorts(candidate => sameProjectCandidate(candidate, selected.candidate.description) ? selected : undefined,
        { isCurrent: trialAuthority.isCurrent, mayInvoke: (_candidate, signal) => !signal.aborted,
          executionRevision: () => "TEST/recovery-trial", mayContinue: (_candidate, signal) => !signal.aborted }, execute);
      const trial = createProjectTitleHost({ initial: selected, authority: trialAuthority.authority, ...trialPorts });
      try {
        assert.equal(await policy.trial(consent, current, async () => {
          const runtime = await trial.start(); titleReads++;
          assert.deepEqual(await runtime.invoke("Empty title", new AbortController().signal),
            { status: "returned", generationId: selected.candidate.description.generationId, value: [] });
          const report = readProjectCleanupReport(await trial.close());
          return { successful: true, cleanupComplete: report.complete && report.settled && report.debts.length === 0 };
        }), true);
      } finally { const report = readProjectCleanupReport(await trial.close()); assert.ok(report.complete && report.settled && report.debts.length === 0); }
      assert.equal(await policy.confirm(consent, current), true);
      const saved: SavedClick = { basis: current, intent: session.createIntent(description(selected.candidate.description)), consent };
      const file = await open(checkpoint, "wx", 0o600);
      try { await file.writeFile(JSON.stringify(saved)); await file.sync(); } finally { await file.close(); }
      const removal = await requestSyntheticTitleRemoval(input.root, fileIdentity);
      // Record removal before the durable disable; interrupt before any unlink.
      assert.equal(await session.setEnabled(false), "applied");
      assert.equal(session.inspect().enabled, false);
      assert.equal((await policy.inspect(consent))?.revoked, false);
      assert.equal((await session.close()).complete, true); owner = undefined;
      return { phase, pid: process.pid, domain, installation: installation.installationId,
        interruptedAfter: "durable-disable-before-physical-removal", processLossRequired: true, physicalDeletion: "pending", removal, removalControls,
        preparations, nativeCalls, titleReads, effects, cleanupComplete: true };
    }
    const saved = JSON.parse(await readFile(checkpoint, "utf8")) as SavedClick;
    const before = { preparations, nativeCalls, titleReads, effects, head: session.inspect().head };
    const refusals: unknown[] = [];
    let physicalRemoval: unknown;
    const start = () => { effects++; throw new Error("Forbidden recovery effect"); };
    if (!fresh) {
      assert.equal(session.inspect().enabled, false);
      assert.deepEqual(attached, { status: "disabled" });
      const consent = await policy.inspect(saved.consent);
      assert.equal(consent?.confirmed, true); assert.equal(consent?.revoked, false); assert.equal(consent?.attempt, null);
      // TEST owner ingress checks persisted installation status before any title
      // read or personal reservation, even with the old confirmed consent.
      const click = session.inspect().enabled ? await policy.begin(saved.consent, saved.intent.attemptId, saved.basis,
        { start, original: id => session.original(id), reconcile: session.reconcile }) : { status: "refused", reason: "installation-disabled" };
      assert.deepEqual(click, { status: "refused", reason: "installation-disabled" });
      refusals.push({ case: "interrupted-removal-old-click", outcome: click, attached, consent });
      assert.equal(preparations, 0);
      const nextIdentity = { installation: "TEST/title-recovery-installation-new", domainId: "TEST/title-recovery-new" };
      const nextBefore = await inspectSyntheticTitleFiles(input.root, nextIdentity);
      await policy.revoke(saved.consent);
      assert.equal((await policy.inspect(saved.consent))?.revoked, true);
      assert.equal((await session.close()).complete, true); owner = undefined;
      const removed = await recoverSyntheticTitleRemoval(input.root, fileIdentity, !session.inspect().enabled);
      assert.equal(removed.complete, true);
      await assert.rejects(inspectSyntheticTitleFiles(input.root, fileIdentity), { code: "ENOENT" });
      await assert.rejects(installSyntheticTitleFiles(input.root, fileIdentity), /removal.installation-identity-already-used/u);
      await assert.rejects(inspectSyntheticTitleFiles(input.root, fileIdentity), { code: "ENOENT" });
      assert.deepEqual(await inspectSyntheticTitleFiles(input.root, nextIdentity), nextBefore);
      physicalRemoval = { removed, newInstallationPreserved: nextBefore, physicalAbsenceConfirmed: true,
        interruptionBoundary: "after durable disable and before physical removal",
        unsupportedCut: "interruption after .next creation and before rename preserves unresolved debt; no automatic reconciliation" };
    } else {
      assert.ok(attached.status === "attached");
      assert.notEqual(current.installation, saved.basis.installation); assert.notEqual(current.domainId, saved.basis.domainId);
      const ports = { start, original: (id: string) => session.original(id), reconcile: session.reconcile };
      const oldClick = await policy.begin(saved.consent, saved.intent.attemptId, saved.basis, ports);
      assert.deepEqual(oldClick, { status: "refused", reason: "stale-basis" });
      refusals.push({ case: "new-installation-old-click", outcome: oldClick });
      const newIntent = session.createIntent(description(selected.candidate.description));
      const oldConsent = await policy.begin(saved.consent, newIntent.attemptId, current, ports);
      assert.deepEqual(oldConsent, { status: "refused", reason: "consent-unavailable" });
      refusals.push({ case: "new-installation-old-consent", outcome: oldConsent });
      // Changed rights/configuration independently refuse the old saved click.
      for (const change of [{ authorityRevision: "TEST/recovery-grant-2" }, { configurationRevision: "TEST/recovery-config-2" }]) {
        current = { ...saved.basis, ...change };
        const outcome = await policy.begin(saved.consent, saved.intent.attemptId, saved.basis, ports);
        assert.deepEqual(outcome, { status: "refused", reason: "stale-basis" });
        refusals.push({ case: "changed-personal-basis", change, outcome });
      }
      assert.deepEqual(await session.original(newIntent.attemptId), { status: "unknown" });
    }
    assert.equal(nativeCalls, before.nativeCalls); assert.equal(titleReads, before.titleReads); assert.equal(effects, 0);
    assert.equal(preparations, before.preparations); assert.deepEqual(session.inspect().head, before.head);
    assert.equal((await policy.inspect(saved.consent))?.attempt, null);
    if (owner !== undefined) { assert.equal((await session.close()).complete, true); owner = undefined; }
    return { phase, pid: process.pid, domain, installation: installation.installationId,
      oldClickDenied: true, oldConsentAdmission: fresh ? "refused" : "not-reached-disabled-ingress", savedConsentRemainsUnspent: true,
      refusals, physicalRemoval, preparations, nativeCalls, titleReads, effects, cleanupComplete: true };
  } catch (cause) {
    failed = true; primaryFailure = cause; throw cause;
  } finally {
    try {
      if (owner !== undefined) assert.equal((await owner.close()).complete, true);
      if (!unresolvedFaultAcquisition) await store.close();
    } catch (cleanup) {
      if (failed) throw new AggregateError([primaryFailure, cleanup], "TEST recovery failed and cleanup remains unresolved");
      throw cleanup;
    }
  }
}
