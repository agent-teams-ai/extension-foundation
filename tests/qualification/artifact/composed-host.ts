import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import type { NodeArtifactTools } from "@extension-foundation/node-artifact";
import { adapterName, compile, contractName, type Pnpm } from "./author-project.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { SignedFixture } from "./registry-fixture.ts";
import { expectedReviewCheckpoint } from "./review-checkpoint-oracle.ts";
import { qualifyTitleChain } from "./chain-qualification.ts";

interface ComposedArchives {
  readonly contractArchive: string;
  readonly adapterArchive: string;
  readonly coreArchive: string;
  readonly plannerArchive: string;
  readonly lmuArchive: string;
}

interface ComposedRequests {
  readonly tools: NodeArtifactTools;
  readonly base: SignedFixture;
  readonly initial: SignedFixture;
  readonly replacement: SignedFixture;
  readonly incompatible: SignedFixture;
}

const runtimePackages = ["@extension-foundation/core", "@extension-foundation/node-artifact", "@extension-foundation/artifact-planner", "@get-modular/core",
  "@get-modular/assembly", "@get-modular/effect", "effect", "live-module-updates"] as const;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

async function copyConsumerSources(repository: string, host: string, inputs: ComposedRequests, stagingRoot: string,
  checkpointPath: string, activeCheckpointPath: string, userDataPath: string) {
  const fixture = join(repository, "tests", "fixtures", "packaged-artifact");
  const relative = join("fixtures", "composed-review-consumer");
  const composed = join(host, relative);
  const bridges = join(host, "tests", "fixtures", "packaged-artifact");
  await mkdir(composed, { recursive: true });
  await mkdir(bridges, { recursive: true });
  // The retained 0.2 cohort stays separate from the editable project and Title source packets.
  const files = (await readdir(join(repository, relative))).filter(name => name.endsWith(".ts") && !name.startsWith("project-") &&
    !name.startsWith("chain-wasm-") && name !== "chain-review-controls.ts" && !name.startsWith("title-")).sort();
  assert.ok(files.includes("index.ts") && files.includes("preparation.ts") && files.includes("journey.ts"));
  for (const name of files) await copyFile(join(repository, relative, name), join(composed, name));
  await copyFile(join(fixture, "consumer.ts"), join(bridges, "consumer.ts"));
  await copyFile(join(fixture, "review-contributions.ts"), join(bridges, "review-contributions.ts"));
  for (const name of ["author-conformance-consumer.ts", "review-conformance.ts", "authoring-kit-profile.ts", "project-kit-profile.ts", "title-kit-profile.ts", "title-rule-contract.ts", "title-chain-inputs.ts"]) {
    await copyFile(join(fixture, name), join(bridges, name));
  }
  await writeFile(join(bridges, "review-contract.ts"), `export * from "${contractName}";\n`);
  await writeFile(join(bridges, "candidate-admission.ts"), `export * from "${adapterName}";\n` +
    `export { validateCandidateEnvelope } from "${adapterName}/schema";\n`);
  await writeFile(join(host, "inputs.ts"), 'import type { ComposedReviewInputs } from "./fixtures/composed-review-consumer/index.js";\n' +
    "export const inputs = " + JSON.stringify({ ...inputs, stagingRoot, checkpointPath, replacementSettings: { limit: 5 } }) +
    " satisfies ComposedReviewInputs;\n");
  await writeFile(join(host, "restart-inputs.ts"),
    'import type { observeDisabledReviewRestart } from "./fixtures/composed-review-consumer/orderly-restart.js";\n' +
    "export const inputs = " + JSON.stringify({ checkpointPath, stagingRoot, expected: expectedReviewCheckpoint(inputs.replacement.digest) }) +
    " satisfies Parameters<typeof observeDisabledReviewRestart>[0];\n");
  const aggregate = { ...inputs, stagingRoot, checkpointPath, activeCheckpointPath, userDataPath, replacementSettings: { limit: 5 } };
  await writeFile(join(host, "aggregate-inputs.ts"),
    'import type { AggregateReviewInputs } from "./fixtures/composed-review-consumer/index.js";\n' +
    "export const inputs = " + JSON.stringify(aggregate) + " satisfies AggregateReviewInputs;\n");
  await writeFile(join(host, "active-restart-inputs.ts"),
    'import type { observeActiveReviewRestart } from "./fixtures/composed-review-consumer/index.js";\n' +
    "export const inputs = " + JSON.stringify({ ...aggregate, expected: expectedActiveCheckpoint(inputs) }) +
    " satisfies Parameters<typeof observeActiveReviewRestart>[0];\n");
  return files.map(name => join(relative, name));
}

function assertInstalledDeclarations(files: readonly string[], repository: string, host: string) {
  const installed = join(host, "node_modules") + sep;
  for (const name of [...runtimePackages, contractName, adapterName]) {
    assert.ok(files.some(path => path.startsWith(installed) && path.includes(name.replaceAll("/", sep)) && path.endsWith(".d.ts")),
      `Actual installed declarations must participate: ${name}`);
  }
  assert.ok(files.every(path => !path.startsWith(join(repository, "packages") + sep)),
    "Producer package sources cannot satisfy the independently installed consumer");
}

function expectedJourney(inputs: ComposedRequests) {
  return {
    profile: "installed-gm-native-effect-lmu-review", incompatible: "unsupported-required-revision",
    finding: "Title length 9 exceeds 5", held: "Title length 90 exceeds 80", receipt: "committed",
    disabledReason: "boundary-closed", removedFiles: 2,
    checkpointPublished: { profile: "orderly-disabled-host-checkpoint", retainedReceipts: 1 },
    preparationControls: { inertOwner: true, closeBeforeAcquisition: true, failedStartupFilesClosed: 1, originalCloseIdentity: true },
    actualEvaluations: 2, actualEffects: 1, borrowedSiblingPreserved: true,
    initialDigest: inputs.initial.digest, replacementDigest: inputs.replacement.digest,
  };
}


/** Independent finite Host oracle: exactly sixteen known publication requests. */
function expectedActiveCheckpoint(inputs: ComposedRequests) {
  let head = { generationId: "repeat-0", revision: "review-head/0" };
  let current = { generationId: "repeat-0", closureId: inputs.initial.digest,
    contract: { id: "fixture/review-invocation", revision: "2" }, profile: "cooperative-operation-v1" };
  const receipts = [];
  for (let index = 1; index <= 16; index++) {
    const previousHead = head;
    current = { generationId: `repeat-${index}`,
      closureId: `${index !== 2 && index % 2 === 0 ? inputs.initial.digest : inputs.replacement.digest}/review-limit/${index + 4}`,
      contract: { id: "fixture/review-invocation", revision: "2" }, profile: "cooperative-operation-v1" };
    head = { generationId: current.generationId, revision: `review-head/${index}` };
    receipts.push({ status: "committed", request: { domainId: "fixture/repeated-review", attemptId: `replace-${index}`,
      basis: "review-enabled/1", expectedHead: previousHead, candidate: current }, previousHead, head });
  }
  return { schemaVersion: 1, domainId: "fixture/repeated-review", enabled: true, head, current, receipts };
}

function expectedAggregateJourney() {
  return { profile: "finite-aggregate-native-review",
    native: { capacity: 3, domains: 2, held: 0, peak: 3, opened: 4, closed: 4, refused: 1, openFailures: 1,
      retirementRestoredAdmission: true, openFailure: "EEXIST", originalOpenFailureUnchanged: true },
    candidate: { limit: 1, refusal: "candidate-capacity", opened: 3, closed: 3, subsequentPreparation: "committed" },
    retention: { limit: 2, peakRetained: 2, refusal: "retention-capacity", opened: 4, closed: 4 },
    work: { limit: 4, peakPending: 4, refusal: "work-capacity", admittedCalls: 5, generations: 2, oneSlotRestored: true },
    attempts: { attemptLimit: 2, failedAttemptsRetained: 2, refusal: "attempt-capacity", originalHandleReplayed: true,
      extraEvaluations: 0, extraFiles: 0 },
    receipts: { receiptLimit: 2, retainedReceipts: 2, retainedAttempts: 3, refusal: "receipt-capacity",
      originalReceiptReplayed: true, refusedCandidateClosed: true, opened: 4, closed: 4 },
    cleanupDebt: { capacity: 3, peakNative: 3, originalCleanup: "incomplete", descriptorReadableAfterFailure: true,
      occupiedAfterFailure: 3, refusedBeforeOpen: true, closeAttempts: 1, retainedPermitsAfterOtherOwnersClose: 1,
      activeRenewal: "retained-native-ownership", emergencyPhysicalCloseOnly: true, originalCleanupUnchanged: true },
    borrowedSiblingPreserved: true, userDataPreserved: true };
}

/** Reuses the owning cold installer, compiler and finite process runner; no parallel qualification stack. */
export async function qualifyComposedReview(repository: string, temporary: string, pnpm: Pnpm,
  artifactArchive: string, typesVersion: string, archives: ComposedArchives, inputs: ComposedRequests,
  chain?: readonly SignedFixture[]) {
  const host = join(temporary, "composed-review-host");
  const stagingRoot = join(temporary, "composed-review-staging");
  const checkpointPath = join(temporary, "composed-review-disabled-checkpoint.json");
  const activeCheckpointPath = join(temporary, "composed-review-active-checkpoint.json");
  const userDataPath = join(temporary, "composed-review-owner-data.txt");
  const userData = Buffer.from("review-owner-data/v1\npreserve this user note\n", "utf8");
  await mkdir(host);
  await mkdir(stagingRoot);
  await writeFile(userDataPath, userData, { flag: "wx" });
  assert.deepEqual(await readdir(host), []);
  assert.equal(sha256(await readFile(archives.lmuArchive)),
    "sha256:2f1120f039a40f92aff15c9d1857b9772b054a509f17802a93d4bce82ae94e05");
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "composed-review-cold-cache"), pnpm, {
    [contractName]: archives.contractArchive, [adapterName]: archives.adapterArchive,
    "@extension-foundation/core": archives.coreArchive, "live-module-updates": archives.lmuArchive,
    "@extension-foundation/artifact-planner": archives.plannerArchive,
  });
  const sources = await copyConsumerSources(repository, host, inputs, stagingRoot, checkpointPath, activeCheckpointPath, userDataPath);
  const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
  const files = await compile(compiler, host, ["inputs.ts", "restart-inputs.ts", "aggregate-inputs.ts", "active-restart-inputs.ts", ...sources], true);
  assertInstalledDeclarations(files, repository, host);
  for (const source of sources) assert.ok(files.includes(join(host, source)), `The strict compiler must cover ${source}`);
  const code = 'import { observeComposedReview } from "./output/fixtures/composed-review-consumer/index.js"; ' +
    'import { inputs } from "./output/inputs.js"; ' +
    `const names = ${JSON.stringify(runtimePackages)}; ` +
    "console.log(JSON.stringify({ pid: process.pid, observed: await observeComposedReview(inputs), " +
    "installedEntries: Object.fromEntries(names.map(name => [name, import.meta.resolve(name)])) }));";
  const execution = await runFile(execPath, ["--input-type=module", "-e", code], { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  const evidence: unknown = JSON.parse(execution.stdout);
  assert.ok(record(evidence) && record(evidence.installedEntries) && record(evidence.observed));
  assert.deepEqual(evidence.observed, expectedJourney(inputs));
  assert.ok(typeof evidence.pid === "number" && Number.isSafeInteger(evidence.pid) && evidence.pid > 0);
  for (const name of runtimePackages) {
    const entry: unknown = evidence.installedEntries[name];
    assert.equal(typeof entry, "string");
    assert.ok((await realpath(fileURLToPath(entry as string))).startsWith(join(host, "node_modules") + sep),
      `Runtime entry must belong to this cold installed Host: ${name}`);
  }
  assert.deepEqual(await readdir(stagingRoot), [], "The first Host drains and removes every native generation before exiting");
  const checkpointBytes = await readFile(checkpointPath);
  assert.deepEqual(JSON.parse(checkpointBytes.toString("utf8")), { ...expectedReviewCheckpoint(inputs.replacement.digest), removed: true });
  // runFile resolves only after the first actual process has exited; this is a
  // fresh process using the same installed Host bootstrap and persisted state.
  const restarted = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeDisabledReviewRestart } from "./output/fixtures/composed-review-consumer/orderly-restart.js"; ' +
    'import { inputs } from "./output/restart-inputs.js"; ' +
    "console.log(JSON.stringify({ pid: process.pid, observed: await observeDisabledReviewRestart(inputs) }));"],
  { cwd: host, timeout: 30_000, maxBuffer: 1024 * 1024 });
  const restartEvidence: unknown = JSON.parse(restarted.stdout);
  assert.ok(record(restartEvidence));
  assert.ok(typeof restartEvidence.pid === "number" && Number.isSafeInteger(restartEvidence.pid) && restartEvidence.pid > 0);
  assert.notEqual(restartEvidence.pid, evidence.pid, "Reconstruction must execute in a different Host process");
  assert.deepEqual(restartEvidence.observed, { profile: "orderly-disabled-fresh-process-restart",
    startup: { status: "refused", reason: "disabled" }, retainedReceipts: 1, originalReceiptReplayed: true,
    checkpointUnchanged: true, compatibilityCalls: 0, preparationCalls: 0, evaluations: 0, effects: 0, stagingEmpty: true });
  assert.deepEqual(await readFile(checkpointPath), checkpointBytes, "Restart cannot rewrite the original authority checkpoint");
  assert.deepEqual(await readdir(stagingRoot), [], "Disabled restart cannot acquire a generation or native staging");
  await rm(checkpointPath);
  const aggregate = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeAggregateReview } from "./output/fixtures/composed-review-consumer/index.js"; ' +
    'import { inputs } from "./output/aggregate-inputs.js"; ' +
    "console.log(JSON.stringify({ pid: process.pid, observed: await observeAggregateReview(inputs) }));"],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.equal(aggregate.stderr, "");
  const aggregateEvidence: unknown = JSON.parse(aggregate.stdout);
  assert.ok(record(aggregateEvidence));
  assert.ok(typeof aggregateEvidence.pid === "number" && Number.isSafeInteger(aggregateEvidence.pid) && aggregateEvidence.pid > 0);
  assert.deepEqual(aggregateEvidence.observed, expectedAggregateJourney());
  assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readFile(userDataPath), userData);

  const repeated = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeRepeatedReview } from "./output/fixtures/composed-review-consumer/index.js"; ' +
    'import { inputs } from "./output/aggregate-inputs.js"; ' +
    "console.log(JSON.stringify({ pid: process.pid, observed: await observeRepeatedReview(inputs) }));"],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.equal(repeated.stderr, "");
  const repeatedEvidence: unknown = JSON.parse(repeated.stdout);
  assert.ok(record(repeatedEvidence));
  assert.ok(typeof repeatedEvidence.pid === "number" && Number.isSafeInteger(repeatedEvidence.pid) && repeatedEvidence.pid > 0);
  assert.deepEqual(repeatedEvidence.observed, { profile: "sixteen-replacements-orderly-active-checkpoint", replacements: 16,
    usefulGenerations: 17, attemptLimit: 16, attemptRefusal: "attempt-capacity", retainedReceipts: 16,
    checkpointPublished: { status: "persisted", profile: "orderly-active-host-checkpoint", retainedReceipts: 16 },
    peakNative: 2, filesOpened: 17, filesClosed: 17, evaluations: 17, effects: 17,
    borrowedSiblingPreserved: true, userDataPreserved: true });
  assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readFile(userDataPath), userData);
  const activeCheckpointBytes = await readFile(activeCheckpointPath);
  assert.deepEqual(JSON.parse(activeCheckpointBytes.toString("utf8")), { ...expectedActiveCheckpoint(inputs), drained: true });

  // The real repeated Host has exited before this fresh incarnation can restore
  // the selected active head; its finite attempt history is never reset in place.
  const renewed = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeActiveReviewRestart } from "./output/fixtures/composed-review-consumer/index.js"; ' +
    'import { inputs } from "./output/active-restart-inputs.js"; ' +
    "console.log(JSON.stringify({ pid: process.pid, observed: await observeActiveReviewRestart(inputs) }));"],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.equal(renewed.stderr, "");
  const renewalEvidence: unknown = JSON.parse(renewed.stdout);
  assert.ok(record(renewalEvidence));
  assert.ok(typeof renewalEvidence.pid === "number" && Number.isSafeInteger(renewalEvidence.pid) && renewalEvidence.pid > 0);
  assert.deepEqual(renewalEvidence.observed, { profile: "orderly-active-fresh-process-renewal", restoredGeneration: "repeat-16",
    restoredReceipts: 16, initialAttemptHistory: 0, newAttemptHistory: 1, finalReceipts: 17, originalReceiptReplayed: true,
    grantRestored: false, explicitGrantApplied: true, checkpointUnchanged: true, evaluations: 2, effects: 2,
    filesOpened: 2, filesClosed: 2, userDataPreserved: true });
  const processes = { initial: evidence.pid, restart: restartEvidence.pid, aggregate: aggregateEvidence.pid,
    repeated: repeatedEvidence.pid, renewed: renewalEvidence.pid };
  assert.equal(new Set(Object.values(processes)).size, 5, "All qualification and reconstruction stages use distinct actual processes");
  assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readFile(userDataPath), userData);
  assert.deepEqual(await readFile(activeCheckpointPath), activeCheckpointBytes);
  await rm(activeCheckpointPath);
  await rm(userDataPath);
  const archiveDigests: Record<string, string> = {};
  for (const [name, path] of Object.entries({ artifactArchive, ...archives })) archiveDigests[name] = sha256(await readFile(path));
  const titleChain = chain === undefined ? undefined : await qualifyTitleChain(repository, host,
    { tools: inputs.tools, stagingRoot, artifacts: chain });
  return { observed: { ...evidence.observed, restart: restartEvidence.observed,
    aggregate: aggregateEvidence.observed, repeated: repeatedEvidence.observed, renewal: renewalEvidence.observed },
    processes, checkpointDigest: sha256(checkpointBytes), activeCheckpointDigest: sha256(activeCheckpointBytes), userDataDigest: sha256(userData),
    compilerInputs: sources, installedEntries: evidence.installedEntries,
    archiveDigests, lockDigest: sha256(await readFile(join(host, "pnpm-lock.yaml"))),
    ...(titleChain === undefined ? {} : { titleChain }) };
}
