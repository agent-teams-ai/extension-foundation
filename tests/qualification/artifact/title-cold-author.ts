import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { TitleAuthoringApprovalPreview } from "../../fixtures/packaged-artifact/title-authoring-session.ts";
import { titleRuleBinding, titleRulePoint } from "../../fixtures/packaged-artifact/title-rule-contract.ts";
import { headingTitleWat, reviewTitleWat } from "../../fixtures/packaged-artifact/title-rule-wasm-source.ts";
import type { Pnpm } from "./author-project.ts";
import { createTitleAuthorPackage, writeTitleAuthoringSupplement } from "./authoring-kit.ts";
import { publishWasmTitleChain } from "./chain-publication.ts";
import { createQualifiedTitleCompiler, readQualifiedTitleRuntime } from "./chain-wasm-qualification.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";
import { installRelocatedProject } from "./project-execution.ts";
import type { ProjectKit } from "./project-packet.ts";
import { createRegistryFixture } from "./registry-fixture.ts";
import { installTitleAuthoringDriver, openTitleAuthoringPublisher, startTitleAuthoringDriver } from "./title-authoring-qualification.ts";
import { titleKitProfile, titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

/** Parent-only TEST launcher. Give the independent writer only publicPacket, never this handle or owner paths.
 * Calling this function launches real native/process resources; importing it does not launch anything.
 * The caller must retain and await close(), including after a writer failure or expiry.
 */
export async function openColdTitleAuthor(input: {
  readonly repository: string; readonly root: string; readonly retainedProject: ProjectKit;
  readonly contractArchive: string; readonly contractDigest: string;
  readonly runtimeReceipt: string; readonly toolsDirectory: string; readonly pnpm: Pnpm;
  readonly lifetimeMs: number;
}) {
  assert.ok(isAbsolute(input.root));
  assert.ok(Number.isSafeInteger(input.lifetimeMs) && input.lifetimeMs >= 60_000 && input.lifetimeMs <= 3_600_000);
  assert.equal(input.retainedProject.facts.profile, titleKitProfile);
  assert.equal(input.retainedProject.facts.lmu.version, titleLmuVersion);
  assert.equal(sha256(await readFile(input.contractArchive)), input.contractDigest);
  // Existing roots are refused. A failed or unknown session is retained, never automatically retried.
  await mkdir(input.root, { mode: 0o700 });
  const ownerRoot = join(input.root, "owner");
  const authorRoot = join(input.root, "author");
  const evidenceRoot = join(input.root, "evidence");
  for (const path of [ownerRoot, authorRoot, evidenceRoot]) await mkdir(path, { mode: 0o700 });
  const stagingRoot = join(ownerRoot, "staging");
  const scratchRoot = join(ownerRoot, "native");
  const cleanupJournalRoot = join(ownerRoot, "cleanup-journal");
  for (const path of [stagingRoot, scratchRoot, cleanupJournalRoot]) await mkdir(path);
  const runtime = await readQualifiedTitleRuntime(input.repository, input.runtimeReceipt);
  const tools = await selectedTools(input.toolsDirectory);
  const project = await installRelocatedProject(input.retainedProject.directory, join(ownerRoot, "runtime"), input.pnpm, input.retainedProject.facts);
  const adapter = await readFile(join(input.repository, "tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts"));
  assert.equal(sha256(adapter), runtime.adapterDigest);
  await mkdir(join(project.directory, "qualification"), { recursive: true });
  await writeFile(join(project.directory, "qualification/run-title-adapter.ts"), adapter, { flag: "wx" });
  const installed = await installTitleAuthoringDriver(input.repository, project.directory);
  const compiler = await createQualifiedTitleCompiler(join(ownerRoot, "compiler"), runtime);
  const releasesRoot = join(ownerRoot, "releases");
  await mkdir(releasesRoot);
  const registry = await createRegistryFixture(releasesRoot, tools);
  let publisher: Awaited<ReturnType<typeof openTitleAuthoringPublisher>> | undefined;
  let driver: Awaited<ReturnType<typeof startTitleAuthoringDriver>> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closing: Promise<unknown> | undefined;
  let active = true;
  const close = () => closing ??= (async () => {
    active = false;
    if (timer !== undefined) clearTimeout(timer);
    // Run every cleanup owner even when an earlier owner reports a debt.
    const results: { owner: string; status: "closed" | "unknown" }[] = [];
    let driverCleanup: Awaited<ReturnType<NonNullable<typeof driver>["close"]>>;
    for (const [owner, release] of [
      ["driver", async () => {
        assert.ok(driver !== undefined, "No driver cleanup receipt was observed");
        driverCleanup = await driver.close();
        assert.ok(driverCleanup !== undefined);
        assert.equal(driverCleanup.cleanup.complete, true);
        assert.equal(driverCleanup.cleanup.settled, true);
        assert.deepEqual(driverCleanup.cleanup.debts, []);
      }],
      ["publisher", async () => { await publisher?.close(); }],
      ["registry", () => registry.close()],
      ["compiler", () => compiler.assertClosed()],
      ["native-scopes", async () => {
        assert.deepEqual(await readdir(scratchRoot), []);
        assert.deepEqual(await readdir(stagingRoot), []);
        assert.deepEqual(await readdir(join(cleanupJournalRoot, "pending")), []);
      }],
    ] as const) {
      try { await release(); results.push({ owner, status: "closed" }); }
      catch { results.push({ owner, status: "unknown" }); }
    }
    const report = { status: results.every(result => result.status === "closed") ? "closed" : "cleanup-unknown",
      results, driver: driverCleanup ?? null };
    await writeFile(join(evidenceRoot, "cleanup.json"), JSON.stringify(report, null, 2), { flag: "wx", mode: 0o600 });
    return report;
  })();
  try {
    const starterPath = join(input.repository, "tests/fixtures/packaged-artifact/title-author-starter.wat");
    const starter = await readFile(starterPath, "utf8");
    const address = /^  addr: (127\.0\.0\.1:[0-9]+)$/mu.exec(await readFile(join(releasesRoot, "registry.yaml"), "utf8"))?.[1];
    assert.ok(address !== undefined, "The owned loopback registry must expose its exact generated address");
    const publicationRegistry = { repository: address + "/publication", transport: "loopback-http",
      registryConfig: join(releasesRoot, "registry-auth.json") } as const;
    const chain = await publishWasmTitleChain(releasesRoot, tools, publicationRegistry, source => compiler.compile(source),
      [reviewTitleWat, headingTitleWat, starter], "1.0.2");
    assert.equal(chain.compiled[2]?.moduleDigest, runtime.modules.starter?.digest);
    const heading = chain.artifacts.find(artifact => artifact.trustedPublisher.id === "publisher/heading-test");
    assert.ok(heading !== undefined);
    const scope = heading.expected.scope;
    const revision = sha256(JSON.stringify({ scope, contractDigest: input.contractDigest, initial: chain.artifacts.map(artifact => artifact.digest) }));
    publisher = await openTitleAuthoringPublisher({ scope, snapshotRevision: () => revision, publish: async captured => {
      assert.ok(active, "Cold author session is closed");
      const next = await chain.replaceThird(captured.source, "1.3.0", captured.metadata);
      const artifacts = chain.artifacts.map(artifact => artifact.trustedPublisher.id === "publisher/rule-test" ? next.artifact : artifact);
      await writeFile(join(evidenceRoot, "publication.json"), JSON.stringify({ captured, artifacts }), { flag: "wx", mode: 0o600 });
      return artifacts;
    } });
    driver = await startTitleAuthoringDriver(project.directory, { initial: chain.artifacts, tools, stagingRoot, authorRoot,
      scratchRoot, cleanupJournalRoot, imageId: runtime.imageId, dockerPath: runtime.dockerPath,
      dockerUseSudo: runtime.dockerUseSudo, snapshotRevision: revision, publisher });
    const sourceKit = join(ownerRoot, "kit-source");
    await mkdir(sourceKit);
    await writeFile(join(sourceKit, "kit.json"), JSON.stringify({ profile: "TEST/cold-title-author", project: project.facts,
      runtimeReceipt: runtime.receiptDigest, driverDigest: installed.moduleDigest }), { flag: "wx" });
    await writeTitleAuthoringSupplement(sourceKit, {
      contractArchive: input.contractArchive,
      snapshot: { profile: "title-rule-authoring-test-v1", scope, revision, source: "selected-release", complete: true,
        configuration: "new-rule-required", points: [{ id: titleRulePoint.id, revision: titleRulePoint.revision,
          operation: titleRuleBinding.operation, dataContract: titleRuleBinding.id, dataRevision: titleRuleBinding.revision,
          publisher: heading.trustedPublisher.id, ownerPluginId: "test.heading", releaseDigest: heading.digest,
          target: heading.expected.target, purpose: "title-rule", contractDigest: input.contractDigest }] },
      executableBridge: { modulePath: driver.bridgePath, facts: { profile: "title-rule-test-coordinator-v1",
        lmuVersion: project.facts.lmu.version, projectKitDigest: sha256(await readFile(join(project.directory, "project.json"))),
        imageId: runtime.imageId, adapterDigest: runtime.adapterDigest, moduleDigest: driver.bridgeDigest } },
    });
    const archive = (name: string) => {
      const entry = project.facts.archives[name]; assert.ok(entry !== undefined);
      return join(project.directory, "archives", entry.file);
    };
    const packet = await createTitleAuthorPackage({ repository: input.repository, temporary: ownerRoot, pnpm: input.pnpm, sourceKit,
      coreArchive: archive("@extension-foundation/core"), artifactArchive: archive("@extension-foundation/node-artifact"),
      watTemplate: { sourcePath: starterPath, digest: sha256(starter) } });
    const members = (await runFile("tar", ["-tzf", packet.archive], { timeout: 30_000 })).stdout.trim().split(/\r?\n/u);
    assert.ok(members.every(path => !path.startsWith("/") && !path.split("/").includes("..") &&
      !path.includes("node_modules") && (!path.endsWith(".ts") || ["title-authoring/starter.ts", "title-authoring/contract.d.ts"].includes(path))));
    await runFile("tar", ["-xzf", packet.archive, "-C", authorRoot], { timeout: 30_000 });
    const publicArchive = join(authorRoot, "title-author-facing.tgz");
    await writeFile(publicArchive, await readFile(packet.archive), { flag: "wx" });
    const expiresAt = new Date(Date.now() + input.lifetimeMs).toISOString();
    const publicPacket = Object.freeze({ directory: authorRoot, archive: publicArchive, digest: packet.digest, scope, revision, expiresAt });
    await writeFile(join(evidenceRoot, "ready.json"), JSON.stringify({ publicPacket, imageId: runtime.imageId,
      projectDigest: sha256(await readFile(join(project.directory, "project.json"))), independentWriter: "not-run" }), { flag: "wx" });
    const ownedDriver = driver;
    let retained: { preview: TitleAuthoringApprovalPreview; digest: string } | undefined;
    let observation = 0;
    timer = setTimeout(() => { void close().catch(() => { /* retained files remain authoritative; caller must await close */ }); }, input.lifetimeMs);
    return Object.freeze({ publicPacket, close,
      observeActive: async (title: string) => {
        assert.ok(active, "Cold author session is closed");
        assert.ok(typeof title === "string" && Buffer.byteLength(title, "utf8") <= 256 && !title.includes("\0"),
          "Owner observation requires a bounded TEST title");
        const head = await ownedDriver.ownerHead();
        const result = await ownedDriver.ownerInvoke(head.head.generationId, title, new AbortController().signal);
        const observed = { head, title, result };
        await writeFile(join(evidenceRoot, "owner-observation-" + (++observation) + ".json"), JSON.stringify(observed),
          { flag: "wx", mode: 0o600 });
        return observed;
      },
      inspectPrepared: async () => {
        assert.ok(active, "Cold author session is closed");
        const result = await ownedDriver.ownerPrepared();
        if (result.status !== "known") { retained = undefined; return result; }
        retained = { preview: result.preview, digest: sha256(JSON.stringify(result.preview)) };
        const { owner: _privateOwner, ...facts } = result.preview;
        return { status: "known", previewDigest: retained.digest, facts };
      },
      approvePrepared: async (attemptId: string, previewDigest: string) => {
        assert.ok(active && retained !== undefined && retained.digest === previewDigest, "Inspect and explicitly approve the exact retained candidate");
        const selected = retained; retained = undefined;
        const result = await ownedDriver.ownerApprovePrepared(attemptId, selected.preview);
        await writeFile(join(evidenceRoot, "owner-approval.json"), JSON.stringify({ attemptId, previewDigest, result }), { flag: "wx", mode: 0o600 });
        return result;
      },
    });
  } catch (cause) {
    await close();
    throw cause;
  }
}
