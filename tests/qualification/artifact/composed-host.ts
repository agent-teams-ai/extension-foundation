import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import { adapterName, compile, contractName, type Pnpm } from "./author-project.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { SignedFixture } from "./registry-fixture.ts";

interface ComposedArchives {
  readonly contractArchive: string;
  readonly adapterArchive: string;
  readonly coreArchive: string;
  readonly lmuArchive: string;
}

interface ComposedRequests {
  readonly tools: {
    readonly oras: { readonly path: string; readonly digest: string };
    readonly cosign: { readonly path: string; readonly digest: string };
  };
  readonly base: SignedFixture;
  readonly initial: SignedFixture;
  readonly replacement: SignedFixture;
  readonly incompatible: SignedFixture;
}

const runtimePackages = ["@extension-foundation/core", "@extension-foundation/node-artifact", "@get-modular/core",
  "@get-modular/assembly", "@get-modular/effect", "effect", "live-module-updates"] as const;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

async function copyConsumerSources(repository: string, host: string, inputs: ComposedRequests, stagingRoot: string, checkpointPath: string) {
  const fixture = join(repository, "tests", "fixtures", "packaged-artifact");
  const relative = join("fixtures", "composed-review-consumer");
  const composed = join(host, relative);
  const bridges = join(host, "tests", "fixtures", "packaged-artifact");
  await mkdir(composed, { recursive: true });
  await mkdir(bridges, { recursive: true });
  const files = (await readdir(join(repository, relative))).filter(name => name.endsWith(".ts")).sort();
  assert.ok(files.includes("index.ts") && files.includes("preparation.ts") && files.includes("journey.ts"));
  for (const name of files) await copyFile(join(repository, relative, name), join(composed, name));
  await copyFile(join(fixture, "consumer.ts"), join(bridges, "consumer.ts"));
  await writeFile(join(bridges, "review-contract.ts"), `export * from "${contractName}";\n`);
  await writeFile(join(bridges, "candidate-admission.ts"), `export * from "${adapterName}";\n` +
    `export { validateCandidateEnvelope } from "${adapterName}/schema";\n`);
  await writeFile(join(host, "inputs.ts"), 'import type { ComposedReviewInputs } from "./fixtures/composed-review-consumer/index.js";\n' +
    "export const inputs = " + JSON.stringify({ ...inputs, stagingRoot, checkpointPath, replacementSettings: { limit: 5 } }) +
    " satisfies ComposedReviewInputs;\n");
  await writeFile(join(host, "restart-inputs.ts"),
    'import type { observeDisabledReviewRestart } from "./fixtures/composed-review-consumer/orderly-restart.js";\n' +
    "export const inputs = " + JSON.stringify({ checkpointPath, stagingRoot, expected: expectedCheckpoint(inputs) }) +
    " satisfies Parameters<typeof observeDisabledReviewRestart>[0];\n");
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

/** Exact known TEST authority history, independent of the runtime's serializer or output. */
function expectedCheckpoint(inputs: ComposedRequests) {
  const previousHead = { generationId: "review-A", revision: "review-head/0" };
  const head = { generationId: "review-B", revision: "review-head/1" };
  const current = { generationId: "review-B", closureId: `${inputs.replacement.digest}/review-limit/5`,
    contract: { id: "document/review-rule", revision: "1" }, profile: "cooperative-operation-v1" };
  return { schemaVersion: 1, domainId: "fixture/document-review", enabled: false, head, current,
    receipts: [{ status: "committed", request: { domainId: "fixture/document-review", attemptId: "review-A-to-B",
      basis: "review-enabled/1", expectedHead: previousHead, candidate: current }, previousHead, head }] };
}

/** Reuses the owning cold installer, compiler and finite process runner; no parallel qualification stack. */
export async function qualifyComposedReview(repository: string, temporary: string, pnpm: Pnpm,
  artifactArchive: string, typesVersion: string, archives: ComposedArchives, inputs: ComposedRequests) {
  const host = join(temporary, "composed-review-host");
  const stagingRoot = join(temporary, "composed-review-staging");
  const checkpointPath = join(temporary, "composed-review-disabled-checkpoint.json");
  await mkdir(host);
  await mkdir(stagingRoot);
  assert.deepEqual(await readdir(host), []);
  assert.equal(sha256(await readFile(archives.lmuArchive)),
    "sha256:2f1120f039a40f92aff15c9d1857b9772b054a509f17802a93d4bce82ae94e05");
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "composed-review-cold-cache"), pnpm, {
    [contractName]: archives.contractArchive, [adapterName]: archives.adapterArchive,
    "@extension-foundation/core": archives.coreArchive, "live-module-updates": archives.lmuArchive,
  });
  const sources = await copyConsumerSources(repository, host, inputs, stagingRoot, checkpointPath);
  const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
  const files = await compile(compiler, host, ["inputs.ts", "restart-inputs.ts", ...sources], true);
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
  assert.deepEqual(JSON.parse(checkpointBytes.toString("utf8")), { ...expectedCheckpoint(inputs), removed: true });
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
  const archiveDigests: Record<string, string> = {};
  for (const [name, path] of Object.entries({ artifactArchive, ...archives })) archiveDigests[name] = sha256(await readFile(path));
  return { observed: { ...evidence.observed, restart: restartEvidence.observed },
    processes: { initial: evidence.pid, restart: restartEvidence.pid }, checkpointDigest: sha256(checkpointBytes),
    compilerInputs: sources, installedEntries: evidence.installedEntries,
    archiveDigests, lockDigest: sha256(await readFile(join(host, "pnpm-lock.yaml"))) };
}
