import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { open, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { selectWasmTitleChain, createTitleChainPorts, type ExecuteTitleArtifact, type TitleChainSelection } from "../chain-wasm-consumer.js";
import { assertTitleCmsConformance } from "../chain-wasm-conformance.js";
import { assertTitleChainReviewControls } from "../chain-review-controls.js";
import { captureProjectBasis } from "../project-selection.js";
import { sameProjectCandidate, createProjectAuthority } from "../project-authority.js";
import { createProjectTitleHost, readProjectCleanupReport } from "../project-host.js";
import { observeTitleHostJourney, observeTitleHostRaces } from "../title-host-journey.js";
import type { TitleGeneration } from "../title-host.js";
import { observeTitleHostLifecycle, observeTitleHostServingFailure } from "../title-host-lifecycle.js";
import { executeTitleRule, type TitleTestRuntime, type TitleCleanupObligation } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import type { IsolatedTitleInputs, SerializedTitleArtifact } from "../../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
export type { IsolatedTitleInputs } from "../../../tests/fixtures/packaged-artifact/title-chain-inputs.js";

/** Existing installed TEST project, with actual artifact/GM/LMU/native paths and synthetic identities only. */
export async function observeIsolatedTitleChain(input: IsolatedTitleInputs) {
  const finite = createProcessExecutor(createNodeProcessAdapter());
  const runFile: TitleTestRuntime["runFile"] = async (command, args, options) => {
    assert.equal(command, input.dockerPath);
    const result = await finite.run({ command: input.dockerUseSudo ? "/usr/bin/sudo" : input.dockerPath,
      args: input.dockerUseSudo ? ["-n", input.dockerPath, ...args] : args, cwd: options.cwd,
      timeoutMs: options.timeout, maxCaptureBytesTotal: options.maxBuffer, strictUtf8: true });
    if (result.exitCode !== 0 || result.signal !== null) throw new Error("title-native-command-failed");
    return { stdout: result.stdout, stderr: result.stderr };
  };
  const journalFile = (kind: "pending" | "settled", obligation: TitleCleanupObligation) => {
    if (!/^[a-f0-9-]{36}$/u.test(obligation.operationId)) throw new Error("invalid-title-cleanup-operation");
    return join(input.cleanupJournalRoot, kind, obligation.operationId + ".json");
  };
  const syncJournal = async (kind: "pending" | "settled") => {
    const directory = await open(join(input.cleanupJournalRoot, kind), "r");
    try { await directory.sync(); } finally { await directory.close(); }
  };
  const context: TitleTestRuntime = { runFile, scratchRoot: input.scratchRoot, imageId: input.imageId, dockerPath: input.dockerPath,
    recordCleanupObligation: async obligation => {
      const record = await open(journalFile("pending", obligation), "wx", 0o600);
      try { await record.writeFile(JSON.stringify(obligation)); await record.sync(); } finally { await record.close(); }
      await syncJournal("pending");
    },
    settleCleanupObligation: async obligation => {
      const path = journalFile("pending", obligation);
      let recorded: unknown;
      try { recorded = JSON.parse(await readFile(path, "utf8")); }
      catch (cause) {
        if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") {
          assert.deepEqual(JSON.parse(await readFile(journalFile("settled", obligation), "utf8")), obligation);
          return;
        }
        throw cause;
      }
      assert.deepEqual(recorded, obligation);
      await rename(path, journalFile("settled", obligation));
      await syncJournal("settled");
      await syncJournal("pending");
    },
  };
  const cleanupSettled = async (value: unknown): Promise<boolean> => {
    if (value === null || typeof value !== "object" || Object.keys(value).sort().join(",") !== "containerName,imageId,operation,operationId,schemaVersion,scratchDirectory" ||
        !("schemaVersion" in value) || value.schemaVersion !== 1 || !("operationId" in value) || typeof value.operationId !== "string" ||
        !/^[a-f0-9-]{36}$/u.test(value.operationId) || !("operation" in value) || (value.operation !== "compile" && value.operation !== "execute") ||
        !("containerName" in value) || value.containerName !== `ef-title-run-test-${value.operationId}` ||
        !("imageId" in value) || value.imageId !== input.imageId || !("scratchDirectory" in value) ||
        value.scratchDirectory !== join(input.scratchRoot, `title-${value.operationId}`)) return false;
    const obligation: TitleCleanupObligation = { schemaVersion: 1, operationId: value.operationId, operation: value.operation,
      containerName: value.containerName, imageId: input.imageId, scratchDirectory: value.scratchDirectory };
    try { await readFile(journalFile("pending", obligation)); return false; }
    catch (cause) { if (!(cause instanceof Error && "code" in cause && cause.code === "ENOENT")) return false; }
    try { assert.deepEqual(JSON.parse(await readFile(journalFile("settled", obligation), "utf8")), obligation); return true; }
    catch { return false; }
  };
  let nativeCalls = 0;
  const moduleDigests = new Set<string>();
  const execute: ExecuteTitleArtifact = async (artifact, title, signal) => {
    const bytes = artifact.copyModule();
    const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}` as const;
    const file = artifact.facts.files.find(value => value.kind === "module" && value.path === artifact.facts.entry);
    assert.equal(file?.digest, digest);
    moduleDigests.add(digest);
    nativeCalls++;
    const result = await executeTitleRule(context, { bytes, digest }, title, signal);
    if (result.status !== "returned") throw new Error("title-native-refused:" + result.reason);
    return result.result;
  };
  const installation = { domainId: "TEST/personal-review", installationId: "TEST/installation-1", scope: "example/publishing", target: "wasm32/extism-v1" };
  const basis = captureProjectBasis(installation, { desiredRevision: "TEST/desired-1", configurationRevision: "TEST/config-1" });
  const requests = (values: readonly SerializedTitleArtifact[]) => values.map(({ signatureBytes, ...value }) => ({ ...value, signatureBundle: Uint8Array.from(signatureBytes) }));
  const select = (artifacts: readonly SerializedTitleArtifact[], generationId: string, external = true, selectedBasis = basis, includeBuiltin = true) => selectWasmTitleChain({ basis: selectedBasis, generationId,
    tools: input.tools, stagingRoot: input.stagingRoot, artifacts: requests(artifacts), currentBasis: () => selectedBasis.basisId, external, includeBuiltin });
  const conformance = await assertTitleCmsConformance();
  // No execution during verification, Core admission or planning.
  const externalOnly = await select(input.initial, "TEST/title-external-only", true, basis, false);
  const initial = await select(input.initial, "TEST/title-A");
  const replacement = await select(input.replacement, "TEST/title-B");
  const rollback = await select(input.initial, "TEST/title-C");
  const reviewControls = await assertTitleChainReviewControls({ basis, generationId: "TEST/title-review-controls", tools: input.tools,
    stagingRoot: input.stagingRoot, artifacts: requests(input.initial), currentBasis: () => basis.basisId }, initial);
  const siblingBasis = captureProjectBasis({ ...installation, domainId: "TEST/sibling-review", installationId: "TEST/installation-2" },
    { desiredRevision: "TEST/sibling-desired-1", configurationRevision: "TEST/sibling-config-1" });
  const optional = await select(input.initial, "TEST/title-optional", false, siblingBasis);
  const controlBasis = captureProjectBasis({ ...installation, domainId: "TEST/personal-owner-controls", installationId: "TEST/installation-owner-controls" },
    { desiredRevision: "TEST/controls-desired-1", configurationRevision: "TEST/controls-config-1" });
  const controlSelection = await select(input.initial, "TEST/title-owner-controls", true, controlBasis);
  const servingBasis = captureProjectBasis({ ...installation, domainId: "TEST/title-serving-recovery", installationId: "TEST/installation-serving-recovery" },
    { desiredRevision: "TEST/serving-desired-1", configurationRevision: "TEST/serving-config-1" });
  const servingInitial = await select(input.initial, "TEST/title-serving-A", true, servingBasis);
  const servingReplacement = await select(input.replacement, "TEST/title-serving-B", true, servingBasis);
  const servingRollback = await select(input.initial, "TEST/title-serving-C", true, servingBasis);
  assert.equal(nativeCalls, 0);
  assert.deepEqual(initial.plan.entries.map(value => value.id).sort(), ["test.heading", "test.review", "test.rule"]);
  assert.deepEqual(optional.plan.entries.map(value => value.id).sort(), ["test.heading", "test.review"]);
  const selections = [externalOnly, initial, replacement, rollback, optional, controlSelection, servingInitial, servingReplacement, servingRollback];
  const resolve = (description: TitleChainSelection["candidate"]["description"]) => selections.find(value => sameProjectCandidate(value.candidate.description, description));
  const makePorts = (owner: ReturnType<typeof createProjectAuthority>, hooks: {
    readonly afterGuest: (candidate: TitleChainSelection["candidate"]["description"], index: number) => Promise<void>;
    readonly executionRevision: () => string;
  } = { afterGuest: async () => {}, executionRevision: () => "TEST/execution-1" }) => createTitleChainPorts(resolve,
    { isCurrent: owner.isCurrent, mayInvoke: (candidate, signal) => !signal.aborted && owner.isActiveCandidate(candidate),
      executionRevision: hooks.executionRevision,
      mayContinue: (_candidate, signal, acceptedRevision) => !signal.aborted && hooks.executionRevision() === acceptedRevision }, execute, { ...hooks, cleanupSettled });
  const checkClose = (raw: Parameters<typeof readProjectCleanupReport>[0]) => {
    const report = readProjectCleanupReport(raw);
    assert.equal(report.complete, true);
    assert.equal(report.settled, true);
    assert.deepEqual(report.debts, []);
    return report;
  };
  // Signed owner/installation facts never grant a caller execution on their own.
  const deniedOwner = createProjectAuthority(initial);
  const deniedPorts = createTitleChainPorts(resolve, { isCurrent: deniedOwner.isCurrent, mayInvoke: () => false, executionRevision: () => "TEST/denied-epoch-1", mayContinue: () => true }, execute);
  const deniedHost = createProjectTitleHost({ initial, authority: deniedOwner.authority, ...deniedPorts });
  const deniedRuntime = await deniedHost.start();
  const denied = await deniedRuntime.invoke("[BUG] Empty title", new AbortController().signal);
  assert.notEqual(denied.status, "returned");
  assert.equal(nativeCalls, 0);
  const deniedCleanup = checkClose(await deniedHost.close());
  // First prove the three-release external chain, then add the independently owned built-in consumer.
  const externalOwner = createProjectAuthority(externalOnly);
  const externalHost = createProjectTitleHost({ initial: externalOnly, authority: externalOwner.authority, ...makePorts(externalOwner) });
  const externalCleanup = await (async () => {
    let closeStarted = false;
    try {
      const externalRuntime = await externalHost.start();
      for (const [title, expected] of [["[BUG] (UI) Empty title", []], ["[BUG] Empty title", ["BUG title needs a component"]], ["Empty title", []]] as const) {
        const observed = await externalRuntime.invoke(title, new AbortController().signal);
        assert.equal(observed.status, "returned");
        if (observed.status === "returned") assert.deepEqual(observed.value, expected);
      }
      closeStarted = true;
      return checkClose(await externalHost.close());
    } finally {
      if (!closeStarted) { closeStarted = true; checkClose(await externalHost.close()); }
    }
  })();
  const optionalOwner = createProjectAuthority(optional);
  const optionalHost = createProjectTitleHost({ initial: optional, authority: optionalOwner.authority, ...makePorts(optionalOwner) });
  const optionalRuntime = await optionalHost.start();
  const sibling = async (title: string, signal: AbortSignal) => {
    const result = await optionalRuntime.invoke(title, signal);
    if (result.status !== "returned") throw new Error("title-optional-invocation-failed");
    return result.value;
  };
  const consent = (selection: TitleChainSelection) => ({ ...selection, consent: { user: "TEST/alice", workspace: "TEST/workspace-one",
    installation: selection.installation.installationId, planId: selection.candidate.description.closureId, artifacts: selection.plan.entries.map(value => value.digest), policyRevision: "TEST/policy-1",
    configurationRevision: selection.configuration.configurationRevision, permission: "personal-title/button/self" as const, candidate: selection.candidate.description } });
  const borrowed = await readFile(input.borrowedDataPath);
  let optionalCloseStarted = false;
  try {
    const controlOwner = createProjectAuthority(controlSelection);
    const controlHost = createProjectTitleHost({ initial: controlSelection, authority: controlOwner.authority, ...makePorts(controlOwner) });
    let controlCloseStarted = false;
    const ownerControls = await (async () => {
      try {
        const runtime = await controlHost.start();
        const isActiveCandidate = (candidate: TitleGeneration) => candidate.profile === "cooperative-operation-v1" &&
          controlOwner.isActiveCandidate({ generationId: candidate.generationId, closureId: candidate.closureId,
            contract: { id: candidate.contract.id, revision: candidate.contract.revision }, profile: "cooperative-operation-v1" });
        const invoke = async (title: string, signal: AbortSignal) => {
          const result = await runtime.invoke(title, signal);
          if (result.status !== "returned") throw new Error("title-owner-control-invocation-refused");
          assert.equal(result.generationId, controlSelection.candidate.description.generationId);
          return result.value;
        };
        const beforeNative = nativeCalls;
        const journey = await observeTitleHostJourney({ selection: () => consent(controlSelection).consent, isActiveCandidate, invoke });
        const afterJourney = nativeCalls;
        const races = await observeTitleHostRaces({ selection: () => consent(controlSelection).consent, isActiveCandidate, invoke });
        const afterRaces = nativeCalls;
        assert.ok(afterJourney > beforeNative && afterRaces > afterJourney, "both owner campaigns must execute actual admitted native code");
        assert.deepEqual(await readFile(input.borrowedDataPath), borrowed);
        controlCloseStarted = true;
        const cleanup = checkClose(await controlHost.close());
        assert.deepEqual(await readdir(join(input.cleanupJournalRoot, "pending")), []);
        return { profile: "TEST/title-actual-native-owner-controls", generationId: controlSelection.candidate.description.generationId,
          installationId: controlSelection.installation.installationId, planId: controlSelection.candidate.description.closureId,
          journey, races, nativeCalls: { journey: afterJourney - beforeNative, races: afterRaces - afterJourney },
          borrowedPreserved: true, cleanup, authority: "existing-project-owner", installationIdentity: "synthetic-TEST-owner-inputs" };
      } finally {
        if (!controlCloseStarted) { controlCloseStarted = true; checkClose(await controlHost.close()); }
      }
    })();
    const lifecycle = await observeTitleHostLifecycle({ initial: consent(initial), replacement: consent(replacement), rollback: consent(rollback), makePorts,
      sibling, expectedInitial: ["BUG title needs a component"], expectedReplacement: [], expectedSibling: [],
      assertBorrowedData: async () => { assert.deepEqual(await readFile(input.borrowedDataPath), borrowed); },
      assertRequiredProviderRemoval: async () => {
        await assert.rejects(select(input.initial.filter(value => value.trustedPublisher.id !== "publisher/heading-test"), "TEST/title-missing"),
          /title-plan-refused:unsatisfiable/u);
      } });
    const servingFailure = await observeTitleHostServingFailure({ initial: consent(servingInitial), replacement: consent(servingReplacement),
      rollback: consent(servingRollback), makePorts, sibling, expectedSibling: [], expectedFinding: "BUG title needs a component",
      assertBorrowedData: async () => { assert.deepEqual(await readFile(input.borrowedDataPath), borrowed); } });
    assert.deepEqual(await readdir(join(input.cleanupJournalRoot, "pending")), []);
    optionalCloseStarted = true;
    const optionalCleanup = checkClose(await optionalHost.close());
    const observed = { profile: "TEST/isolated-three-publisher-title-chain", target: "wasm32/extism-v1", nativeCalls,
      executedModuleDigests: [...moduleDigests].sort(), initialArtifacts: initial.plan.entries, replacementArtifacts: replacement.plan.entries,
      optionalArtifacts: optional.plan.entries, conformance, reviewControls, lifecycle, ownerControls, servingFailure,
      cleanup: { denied: deniedCleanup, external: externalCleanup, optional: optionalCleanup } };
    await writeFile(input.reportPath, JSON.stringify(observed, null, 2), { flag: "wx" });
    return observed;
  } finally {
    if (!optionalCloseStarted) {
      optionalCloseStarted = true;
      checkClose(await optionalHost.close());
    }
  }
}
