import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execPath } from "node:process";
import type { NodeArtifactTools } from "@extension-foundation/node-artifact";
import type { SerializedTitleArtifact } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";
import { titleRulePoint, titleRuleBinding } from "../../fixtures/packaged-artifact/title-rule-contract.ts";
import { thirdTitleWat } from "../../fixtures/packaged-artifact/title-rule-wasm-source.ts";
import type { createAuthoringKit } from "./authoring-kit.ts";
import type { ProjectKit } from "./project-packet.ts";
import type { QualifiedTitleRuntime } from "./chain-wasm-qualification.ts";
import { packTitleContract, type publishWasmTitleChain } from "./chain-publication.ts";
import { installTitleAuthoringDriver, openTitleAuthoringPublisher, startTitleAuthoringDriver } from "./title-authoring-qualification.ts";
import { qualifyTitlePanel } from "./title-panel-qualification.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { Pnpm } from "./author-project.ts";
interface TitleKitTest {
  readonly project: ProjectKit;
  readonly initial: readonly SerializedTitleArtifact[];
  readonly replaceThird: Awaited<ReturnType<typeof publishWasmTitleChain>>["replaceThird"];
  readonly runtime: QualifiedTitleRuntime;
  readonly compiler: { readonly assertClosed: () => Promise<void> };
}
type AuthorKit = Awaited<ReturnType<typeof createAuthoringKit>>;
type TitleOptions = NonNullable<Parameters<typeof createAuthoringKit>[0]["titleAuthoring"]>;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** Owned TEST endpoint; returned options feed the existing kit producer exactly once. */
export async function openTitleKitQualification(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm;
  readonly tools: NodeArtifactTools; readonly titleTest: TitleKitTest;
}) {
  const { repository, titleTest } = input;
  const root = join(input.temporary, "title-kit-qualification");
  const authorRoot = join(root, "author");
  const stagingRoot = join(root, "staging");
  const scratchRoot = join(root, "native");
  const cleanupJournalRoot = join(root, "cleanup-journal");
  for (const path of [authorRoot, stagingRoot, scratchRoot, cleanupJournalRoot]) await mkdir(path, { recursive: true });
  const contractArchive = await packTitleContract(repository, join(root, "contract-producer"), input.pnpm);
  const contractDigest = sha256(await readFile(contractArchive));
  const heading = titleTest.initial.find(artifact => artifact.trustedPublisher.id === "publisher/heading-test");
  assert.ok(heading !== undefined);
  assert.equal(heading.expected.target, "wasm32/extism-v1");
  const scope = heading.expected.scope;
  const revision = sha256(JSON.stringify({ profile: "TEST/title-authoring", scope, contractDigest,
    artifacts: titleTest.initial.map(artifact => artifact.digest) }));
  const installed = await installTitleAuthoringDriver(repository, titleTest.project.directory);
  const publisher = await openTitleAuthoringPublisher({ scope, snapshotRevision: () => revision, publish: async captured => {
    const next = await titleTest.replaceThird(captured.source, "1.2.0", captured.metadata);
    assert.equal(next.artifact.trustedPublisher.keyDigest, titleTest.initial.find(value => value.trustedPublisher.id === "publisher/rule-test")?.trustedPublisher.keyDigest);
    return titleTest.initial.map(artifact => artifact.trustedPublisher.id === "publisher/rule-test" ? next.artifact : artifact);
  } });
  let driver: Awaited<ReturnType<typeof startTitleAuthoringDriver>>;
  try {
    driver = await startTitleAuthoringDriver(titleTest.project.directory, { initial: titleTest.initial, tools: input.tools,
      stagingRoot, authorRoot, scratchRoot, cleanupJournalRoot, imageId: titleTest.runtime.imageId,
      dockerPath: titleTest.runtime.dockerPath, dockerUseSudo: titleTest.runtime.dockerUseSudo,
      snapshotRevision: revision, publisher });
  } catch (cause) { await publisher.close(); throw cause; }
  const starterPath = join(repository, "tests/fixtures/packaged-artifact/title-author-starter.wat");
  const titleAuthoring: TitleOptions = {
    contractArchive, snapshot: { profile: "title-rule-authoring-test-v1", scope, revision, source: "selected-release",
      complete: true, configuration: "new-rule-required", points: [{ id: titleRulePoint.id, revision: titleRulePoint.revision,
        operation: titleRuleBinding.operation, dataContract: titleRuleBinding.id, dataRevision: titleRuleBinding.revision,
        publisher: heading.trustedPublisher.id, ownerPluginId: "test.heading", releaseDigest: heading.digest,
        target: heading.expected.target, purpose: "title-rule", contractDigest }] },
    executableBridge: { modulePath: driver.bridgePath, facts: { profile: "title-rule-test-coordinator-v1",
      lmuVersion: titleTest.project.facts.lmu.version, projectKitDigest: sha256(await readFile(join(titleTest.project.directory, "project.json"))),
      imageId: titleTest.runtime.imageId, adapterDigest: titleTest.runtime.adapterDigest, moduleDigest: driver.bridgeDigest } },
    watTemplate: { sourcePath: starterPath, digest: sha256(await readFile(starterPath)) },
  };
  let closing: Promise<unknown> | undefined;
  const close = () => closing ??= (async () => {
    let cleanup: Awaited<ReturnType<typeof driver.close>>;
    try { cleanup = await driver.close(); } finally { await publisher.close(); }
    assert.ok(cleanup !== undefined, "Physical child exit alone is not a retained cleanup report");
    assert.equal(cleanup.cleanup.complete, true); assert.equal(cleanup.cleanup.settled, true); assert.deepEqual(cleanup.cleanup.debts, []);
    await titleTest.compiler.assertClosed();
    assert.deepEqual(await readdir(scratchRoot), []);
    assert.deepEqual(await readdir(join(cleanupJournalRoot, "pending")), []);
    assert.deepEqual(await readdir(stagingRoot), []);
    return { status: "closed", driver: cleanup, publisher: "closed", nativeJournal: "empty", scratch: "empty" };
  })();
  return Object.freeze({ titleAuthoring, close, qualify: (kit: AuthorKit) => qualifyDeliveredTitleKit({ repository, root, authorRoot, scope, revision, driver, installed, contractDigest }, kit) });
}

async function qualifyDeliveredTitleKit(input: {
  readonly repository: string; readonly root: string; readonly authorRoot: string; readonly scope: string; readonly revision: string;
  readonly driver: Awaited<ReturnType<typeof startTitleAuthoringDriver>>;
  readonly installed: Awaited<ReturnType<typeof installTitleAuthoringDriver>>; readonly contractDigest: string;
}, kit: AuthorKit) {
  const { repository, root, authorRoot, scope, revision, driver } = input;
  const packet = kit.titleAuthoring?.authorPackage;
  assert.ok(packet !== undefined, "The same producer run must deliver its title-only archive");
  assert.equal(sha256(await readFile(packet.archive)), packet.digest);
  const entries = (await runFile("tar", ["-tzf", packet.archive], { timeout: 30_000 })).stdout.trim().split(/\r?\n/u);
  assert.ok(entries.every(path => !path.startsWith("/") && !path.split("/").includes("..")));
  assert.ok(entries.every(path => !path.includes("node_modules") && !path.includes("project/") &&
    (!path.endsWith(".ts") || path === "title-authoring/starter.ts" || path === "title-authoring/contract.d.ts")),
  "Cold author receives public contract/template bytes, never Host sources or either runtime closure");
  await runFile("tar", ["-xzf", packet.archive, "-C", authorRoot], { timeout: 30_000 });
  const sourcePath = join(authorRoot, "rule.wat");
  const metadataPath = join(authorRoot, "declarations.json");
  const inputPath = join(authorRoot, "author-input.json");
  await writeFile(sourcePath, thirdTitleWat, { flag: "wx" });
  await writeFile(inputPath, JSON.stringify({ id: "test/bug-component", payload: { label: "Component", message: "Add a component name" } }), { flag: "wx" });
  const commands: { action: string; exit: number; outputBytes: number }[] = [];
  async function tool(action: string, flags: readonly string[] = [], expectedExit = 0) {
    let stdout: string; let exit = 0;
    try { stdout = (await runFile(execPath, [join(authorRoot, "review-title-author.mjs"), action, "--scope", scope, "--revision", revision, ...flags],
      { cwd: authorRoot, timeout: 600_000, maxBuffer: 131072 })).stdout; }
    catch (cause) {
      assert.ok(cause instanceof Error && "code" in cause && cause.code === 1 && "stdout" in cause && typeof cause.stdout === "string");
      stdout = cause.stdout; exit = 1;
    }
    assert.equal(exit, expectedExit);
    const result: unknown = JSON.parse(stdout);
    assert.ok(record(result) && typeof result.status === "string");
    commands.push({ action, exit, outputBytes: Buffer.byteLength(stdout) });
    return result;
  }
  const common = ["--source", sourcePath, "--metadata", metadataPath, "--operation", "title-author-qualification"];
  const discovery = await tool("discover"); assert.equal(discovery.status, "known");
  const description = await tool("describe"); assert.equal(description.status, "known");
  const created = await tool("create", ["--input", inputPath]); assert.equal(created.status, "created");
  assert.ok(Array.isArray(created.metadata));
  await writeFile(metadataPath, JSON.stringify(created.metadata), { flag: "wx" });
  const checked = await tool("check", ["--metadata", metadataPath]); assert.equal(checked.status, "metadata-checked");
  const prepared = await tool("check", common); assert.equal(prepared.status, "prepared");
  assert.equal(prepared.sourceDigest, sha256(Buffer.from(thirdTitleWat)));
  const beforePremature = await driver.ownerHead();
  const premature = await tool("update", [...common.slice(0, -1), "early-precondition-update"], 1);
  assert.equal(premature.status, "refused"); assert.deepEqual(await driver.ownerHead(), beforePremature);
  const preview = await tool("preview", common); assert.equal(preview.status, "previewed");
  assert.ok(record(preview.facts)); assert.equal(preview.facts.nativeExecution, false); assert.equal(preview.facts.installation, "not-applied");
  const previewOnly = await tool("update", [...common.slice(0, -1), "preview-only-update"], 1);
  assert.equal(previewOnly.status, "refused"); assert.deepEqual(await driver.ownerHead(), beforePremature);
  const trial = await tool("try", common); assert.equal(trial.status, "tried"); assert.ok(record(trial.facts));
  assert.deepEqual(trial.facts.cases, [{ id: "with-component", outcome: "fits" }, { id: "missing-component", outcome: "remark" }, { id: "ordinary", outcome: "fits" }]);
  assert.equal(trial.facts.cleanup, "complete");
  const explanation = await tool("explain", ["--reason", "unsupported-required-revision"], 1);
  assert.equal(explanation.reason, "revision-incompatible");
  const panel = await qualifyTitlePanel(repository, join(root, "panel"), { readAuthority: driver.ownerHead,
    invoke: driver.ownerInvoke, updateRule: async () => {
      const updated = await tool("update", common); assert.equal(updated.status, "updated");
      assert.deepEqual(updated.artifactDigests, prepared.artifactDigests);
      assert.equal(updated.sourceDigest, prepared.sourceDigest);
    } }, { initial: "BUG title needs a component", replacement: "Add a component name" });
  assert.equal(sha256(await readFile(sourcePath)), prepared.sourceDigest);
  const report = { profile: "TEST/title-authoring-seven-actions", author: "scripted-qualification", independentWriter: "pending",
    archive: packet.digest, contract: input.contractDigest, driverModule: input.installed.moduleDigest,
    sourceDigest: prepared.sourceDigest, metadataDigest: checked.metadataDigest, artifactDigests: prepared.artifactDigests,
    commands, contextBytes: "not-observed", manualFixes: "not-observed", panel };
  await writeFile(join(root, "title-kit-evidence.json"), JSON.stringify(report, null, 2), { flag: "wx" });
  return report;
}
