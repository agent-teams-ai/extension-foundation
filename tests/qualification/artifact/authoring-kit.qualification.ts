import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, sep } from "node:path";
import { env, execPath } from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { qualifyIndependentAuthor } from "./author-host.ts";
import { contractName } from "./author-project.ts";
import { createRegistryFixture } from "./registry-fixture.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";
import { qualifiedArchiveName } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";
import { authoringKitFile, authoringKitProfile, type AuthoringKitManifest } from "../../fixtures/packaged-artifact/authoring-kit-profile.ts";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const pnpm = async (args: readonly string[], cwd: string) => {
  await runFile("pnpm", args, { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
};
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** Local convenience uses the same author-only producer; CI supplies its existing campaign archive. */
async function produceSelectedKit(temporary: string, tools: Awaited<ReturnType<typeof selectedTools>>) {
  const producer = join(temporary, "producer");
  await mkdir(producer);
  const archives = join(producer, "archives");
  await mkdir(archives);
  await pnpm(["--dir", "packages/node-artifact", "pack", "--pack-destination", archives], repository);
  const artifactArchive = join(archives, qualifiedArchiveName("packages/node-artifact"));
  const types = JSON.parse(await readFile(join(repository, "node_modules", "@types", "node", "package.json"), "utf8")) as { version: string };
  const publisher = join(producer, "publisher");
  await mkdir(publisher);
  const registry = await createRegistryFixture(publisher, tools);
  try {
    await qualifyIndependentAuthor(repository, producer, registry, pnpm, artifactArchive, types.version, tools, undefined);
    const archive = join(temporary, authoringKitFile);
    await copyFile(join(producer, authoringKitFile), archive, constants.COPYFILE_EXCL);
    return archive;
  } finally {
    await registry.close();
    await rm(producer, { recursive: true });
  }
}

test("relocated authoring kit checks an ordinary project, signs its actual bundle and preserves update/restart receipts", { timeout: 600_000 }, async context => {
  assert.ok(env.EF_ARTIFACT_TOOLS_DIR && isAbsolute(env.EF_ARTIFACT_TOOLS_DIR));
  const tools = await selectedTools(env.EF_ARTIFACT_TOOLS_DIR);
  const temporary = await mkdtemp(join(dirname(repository), "ef-authoring-consumer-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  const supplied = env.EF_AUTHORING_KIT_ARCHIVE;
  if (supplied !== undefined) assert.ok(isAbsolute(supplied), "The retained authoring kit must be an absolute archive path");
  const archive = supplied ?? await produceSelectedKit(temporary, tools);
  const captured = join(temporary, "captured-kit.tgz");
  await copyFile(archive, captured, constants.COPYFILE_EXCL);
  const archiveDigest = sha256(await readFile(captured));
  const kit = join(temporary, "relocated-kit");
  await mkdir(kit);
  await runFile("tar", ["-xzf", captured, "-C", kit], { timeout: 30_000 });
  const kitFacts = JSON.parse(await readFile(join(kit, "kit.json"), "utf8")) as AuthoringKitManifest;
  assert.equal(kitFacts.profile, authoringKitProfile);
  const frozenLock = await readFile(join(kit, "pnpm-lock.yaml"));
  assert.ok(!frozenLock.includes(Buffer.from(repository)), "The relocatable lock cannot reference the producer checkout");
  await pnpm(["install", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile"], kit);
  assert.deepEqual(await readFile(join(kit, "pnpm-lock.yaml")), frozenLock);
  const project = join(temporary, "ordinary-author-project");
  await cp(join(kit, "starter"), project, { recursive: true, errorOnExist: true });
  const contractArchive = join(kit, "archives", kitFacts.archives[contractName]!.file);
  const installStarted = performance.now();
  await pnpm(["add", "--save-dev", "--offline", "--ignore-scripts", "--ignore-pnpmfile", contractArchive], project);
  const installMs = Math.round(performance.now() - installStarted);
  const projectManifest = JSON.parse(await readFile(join(project, "package.json"), "utf8")) as Record<string, unknown>;
  assert.ok(object(projectManifest.devDependencies));
  assert.deepEqual(Object.keys(projectManifest.devDependencies), [contractName]);
  assert.equal(projectManifest.dependencies, undefined);
  const projectLock = await readFile(join(project, "pnpm-lock.yaml"), "utf8");
  for (const forbidden of ["@extension-foundation/", "@get-modular/", "live-module-updates", "node-or-bun", "typescript@", "effect@"]) {
    assert.ok(!projectLock.includes(forbidden), "The editable semantic project cannot acquire outer development/Host dependencies");
  }
  const compiler = join(kit, "node_modules", "typescript", "bin", "tsc");
  assert.ok((await realpath(compiler)).startsWith(join(kit, "node_modules") + sep));
  const checkStarted = performance.now();
  const checked = await runFile(execPath, [compiler, "--project", join(project, "tsconfig.json"), "--listFiles", "--pretty", "false"],
    { cwd: project, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ok(checked.stdout.includes("document-review-contract") && !checked.stdout.includes(repository),
    "The original editable project resolves actual public contract declarations without producer sources");
  const checkMs = Math.round(performance.now() - checkStarted);
  const authorSources = (await readdir(join(project, "src"), { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith(".ts"))
    .map(entry => join(entry.parentPath, entry.name)).sort();
  const sourceSizes = await Promise.all(authorSources.map(async path => ({
    file: path.slice(project.length + 1).split(sep).join("/"),
    nonblankLines: (await readFile(path, "utf8")).split(/\r?\n/u).filter(line => line.trim().length > 0).length,
  })));
  assert.ok(sourceSizes.length > 0 && sourceSizes.every(source => source.nonblankLines > 0));
  async function refusedSource(source: string, name: string, reason: string, dependencyProfile?: string) {
    const refusedOutput = join(temporary, name);
    await assert.rejects(runFile(execPath, [join(kit, "review-author.mjs"), "--source", source, "--output", refusedOutput, "--tools", env.EF_ARTIFACT_TOOLS_DIR!,
      ...(dependencyProfile === undefined ? [] : ["--dependency-profile", dependencyProfile])],
      { cwd: project, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 }),
    (error: unknown) => error instanceof Error && "code" in error && error.code === 1);
    const refusal: unknown = JSON.parse(await readFile(join(refusedOutput, "authoring-failure.json"), "utf8"));
    assert.ok(object(refusal) && refusal.status === "failed" && typeof refusal.action === "string" && refusal.action.length > 0);
    assert.equal(refusal.reason, reason);
    assert.deepEqual(await readdir(refusedOutput), ["authoring-failure.json"]);
  }
  await refusedSource(join(temporary, "absent-source"), "missing-source-result", "source-missing");
  const noEntry = join(temporary, "missing-entry-source");
  await mkdir(noEntry);
  await refusedSource(noEntry, "missing-entry-result", "source-entry-missing");
  const runtimeImport = join(temporary, "external-runtime-source");
  await cp(join(project, "src"), runtimeImport, { recursive: true, errorOnExist: true });
  await writeFile(join(runtimeImport, "index.ts"), (await readFile(join(runtimeImport, "index.ts"), "utf8")) +
    `\nexport { reviewSettings } from "${contractName}";\n`);
  await refusedSource(runtimeImport, "external-runtime-result", "runtime-import");
  const hostLauncher = join(kit, "run-host.mjs");
  const qualifiedLauncher = await readFile(hostLauncher);
  try {
    await writeFile(hostLauncher, Buffer.concat([qualifiedLauncher, Buffer.from("\n")]));
    await refusedSource(join(project, "src"), "changed-launcher-result", "kit-files-mismatch");
  } finally { await writeFile(hostLauncher, qualifiedLauncher); }
  const output = join(temporary, "author-result");
  const qualifyStarted = performance.now();
  await runFile(execPath, [join(kit, "review-author.mjs"), "--source", join(project, "src"), "--output", output, "--tools", env.EF_ARTIFACT_TOOLS_DIR],
    { cwd: project, timeout: 240_000, maxBuffer: 4 * 1024 * 1024 });
  const qualifyMs = Math.round(performance.now() - qualifyStarted);
  const authorExperience = { editableSourceFiles: sourceSizes, nonblankSourceLines: sourceSizes.reduce((sum, file) => sum + file.nonblankLines, 0),
    directCommandsAfterStarterCopy: ["install contract", "strict typecheck", "qualify author"], installMs, checkMs, qualifyMs,
    humanTimeToFirstPluginMeasured: false };
  const evidenceBytes = await readFile(join(output, "authoring-evidence.json"));
  const evidence: unknown = JSON.parse(evidenceBytes.toString("utf8"));
  assert.ok(object(evidence) && evidence.status === "passed" && object(evidence.installed) && object(evidence.restart));
  assert.ok(object(evidence.project) && object(evidence.project.journey) && object(evidence.project.journey.observed));
  assert.equal(evidence.project.profile, "project-review-integration-v1");
  assert.deepEqual(evidence.project.lmu, kitFacts.project.lmu);
  assert.equal(evidence.project.lock, kitFacts.project.lock);
  assert.deepEqual(evidence.project.sources, kitFacts.project.sources);
  assert.equal(evidence.project.journey.observed.lateSelectionAfterStart, true);
  assert.equal(evidence.project.journey.observed.sameDomainGenerationDifferentInstallations, true);
  assert.equal(evidence.kitManifest, sha256(await readFile(join(kit, "kit.json"))));
  assert.notEqual(evidence.installed.processId, evidence.restart.processId);
  assert.equal(evidence.installed.checkpoint, evidence.restart.checkpoint);
  assert.ok(object(evidence.installed.conformance) && evidence.installed.conformance.totalCases === 28);
  assert.ok(object(evidence.restart.restart));
  assert.deepEqual(evidence.restart.restart, { profile: "orderly-disabled-fresh-process-restart", startup: { status: "refused", reason: "disabled" },
    retainedReceipts: 1, originalReceiptReplayed: true, checkpointUnchanged: true, compatibilityCalls: 0,
    preparationCalls: 0, evaluations: 0, effects: 0, stagingEmpty: true });
  // An ordinary outside source project uses a reviewed direct and transitive npm dependency.
  const dependencySource = join(temporary, "dependency-author-source");
  await cp(join(project, "src"), dependencySource, { recursive: true, errorOnExist: true });
  const dependencyEntry = join(dependencySource, "index.ts");
  const originalEntry = await readFile(dependencyEntry, "utf8");
  assert.ok(originalEntry.includes("settings.queues.includes(queue)"));
  const dependencyAuthor = 'import stripAnsi from "strip-ansi";\n' +
    originalEntry.replace("settings.queues.includes(queue)", "stripAnsi(queue) === queue && settings.queues.includes(queue)");
  await writeFile(dependencyEntry, dependencyAuthor);
  const dependencyOutput = join(temporary, "dependency-author-result");
  await runFile(execPath, [join(kit, "review-author.mjs"), "--source", dependencySource, "--output", dependencyOutput,
    "--tools", env.EF_ARTIFACT_TOOLS_DIR, "--dependency-profile", "strip-ansi-v1"],
  { cwd: project, timeout: 240_000, maxBuffer: 4 * 1024 * 1024 });
  const dependencyEvidence: unknown = JSON.parse(await readFile(join(dependencyOutput, "authoring-evidence.json"), "utf8"));
  assert.ok(object(dependencyEvidence) && dependencyEvidence.status === "passed" && object(dependencyEvidence.dependencies));
  assert.equal(dependencyEvidence.dependencies.profile, "strip-ansi-v1");
  assert.ok(object(dependencyEvidence.dependencies.packages));
  assert.deepEqual(Object.keys(dependencyEvidence.dependencies.packages).sort(), ["ansi-regex", "strip-ansi"]);
  assert.ok(Array.isArray(dependencyEvidence.dependencies.inputs) &&
    dependencyEvidence.dependencies.inputs.length >= 2);
  assert.notEqual(dependencyEvidence.executable, evidence.executable);
  assert.ok(object(dependencyEvidence.project) && object(dependencyEvidence.project.journey) && object(dependencyEvidence.project.journey.observed));
  assert.ok(object(dependencyEvidence.project.journey.observed.multiSelection));
  assert.equal(dependencyEvidence.project.journey.observed.multiSelection.independentClosurePreserved, true);
  assert.ok(object(dependencyEvidence.project.journey.observed.compatibility));
  assert.equal(dependencyEvidence.project.journey.observed.compatibility.oldBytesUsed, true);
  const editedFiles = (await Promise.all(authorSources.map(async path => {
    const file = path.slice(join(project, "src").length + 1);
    const before = await readFile(path);
    const after = await readFile(join(dependencySource, file));
    return before.equals(after) ? null : file.split(sep).join("/");
  }))).filter(file => file !== null);
  assert.deepEqual(editedFiles, ["index.ts"], "Adding the reviewed dependency edits only the author's entry");
  const editedAuthor = { editedFiles, addedNonblankLines: dependencyAuthor.split(/\r?\n/u).filter(line => line.trim()).length -
    originalEntry.split(/\r?\n/u).filter(line => line.trim()).length };
  const dependencyArchives = (await readdir(dependencyOutput)).filter(name => name.endsWith(".tgz"));
  assert.equal(dependencyArchives.length, 1);
  const dependencyArchive = join(dependencyOutput, dependencyArchives[0]!);
  assert.equal(sha256(await readFile(dependencyArchive)), dependencyEvidence.archive);
  assert.ok(object(dependencyEvidence.installed) && object(dependencyEvidence.installed.conformance));
  assert.equal(dependencyEvidence.installed.conformance.totalCases, 28);
  assert.ok(object(dependencyEvidence.restart));
  assert.notEqual(dependencyEvidence.installed.processId, dependencyEvidence.restart.processId);
  await writeFile(dependencyEntry, dependencyAuthor + `\nexport { reviewSettings } from "${contractName}";\n`);
  await refusedSource(dependencySource, "dependency-unapproved-import-result", "runtime-import", "strip-ansi-v1");
  const wrong = join(temporary, "wrong-unit-source");
  await cp(join(project, "src"), wrong, { recursive: true, errorOnExist: true });
  const helper = join(wrong, "review-authoring-finding.ts");
  const original = await readFile(helper, "utf8");
  assert.ok(original.includes("title.length"));
  await writeFile(helper, original.replaceAll("title.length", "Array.from(title).length"));
  const badOutput = join(temporary, "refused-author-result");
  await assert.rejects(runFile(execPath, [join(kit, "review-author.mjs"), "--source", wrong, "--output", badOutput, "--tools", env.EF_ARTIFACT_TOOLS_DIR],
    { cwd: project, timeout: 180_000, maxBuffer: 4 * 1024 * 1024 }),
  (error: unknown) => error instanceof Error && "code" in error && error.code === 1);
  const refusal: unknown = JSON.parse(await readFile(join(badOutput, "authoring-failure.json"), "utf8"));
  assert.ok(object(refusal));
  assert.equal(refusal.status, "failed");
  assert.equal(refusal.reason, "semantic-case-failed");
  assert.equal(refusal.contractCase, "utf16-over-limit");
  assert.deepEqual(await readdir(badOutput), ["authoring-failure.json"], "A failed author cannot acquire a success receipt or qualified archive");
  assert.ok((await readdir(temporary)).every(name => !name.startsWith("ef-review-author-work-")), "Both CLI paths close and remove their native work directories");
  if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined) {
    assert.ok(isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR));
    await mkdir(env.EF_QUALIFICATION_ARTIFACT_DIR, { recursive: true });
    for (const name of await readdir(output)) await copyFile(join(output, name), join(env.EF_QUALIFICATION_ARTIFACT_DIR, name), constants.COPYFILE_EXCL);
    await copyFile(dependencyArchive, join(env.EF_QUALIFICATION_ARTIFACT_DIR, "dependency-" + dependencyArchives[0]!), constants.COPYFILE_EXCL);
    await copyFile(join(dependencyOutput, "authoring-evidence.json"), join(env.EF_QUALIFICATION_ARTIFACT_DIR, "dependency-authoring-evidence.json"), constants.COPYFILE_EXCL);
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "authoring-kit-consumer.json"), JSON.stringify({
      profile: authoringKitProfile, kit: archiveDigest, editableProject: { onlySemanticDependency: contractName, strictTypecheck: true, authorExperience },
      evidence: sha256(evidenceBytes), projectIntegration: evidence.project, knownBadControl: refusal,
      dependencyAuthor: { executable: dependencyEvidence.executable, dependencies: dependencyEvidence.dependencies, editedAuthor,
        installed: dependencyEvidence.installed.conformance, restart: dependencyEvidence.restart.restart },
      inputRefusals: ["source-missing", "source-entry-missing", "runtime-import", "kit-files-mismatch"],
    }, null, 2), { flag: "wx" });
  }
  context.diagnostic(JSON.stringify({ profile: authoringKitProfile, kit: archiveDigest, editableProject: true,
    sameArchiveInstalledAndUpdated: true, freshProcessRestart: true, knownBadControl: "utf16-over-limit", authorExperience, editedAuthor }));
});
