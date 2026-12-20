import { runTitleAuthoringAction } from "./authoring-actions.ts";
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { arch, argv, execPath, platform } from "node:process";
import { fileURLToPath } from "node:url";
import { authorName, contractName } from "./author-project.ts";
import { buildExternalAuthor, npmAuthorProfile } from "./external-author-source.ts";
import { AuthoringRefusal, authoringAction, type AuthoringRefusalReason } from "./authoring-refusal.ts";
import { createRegistryFixture } from "./registry-fixture.ts";
import { runFile, runNativeFile, selectedTools, sha256 } from "./native-tools.ts";
import { nativeFailureDiagnostic } from "./native-failure-report.ts";
import { expectedReviewCheckpoint } from "./review-checkpoint-oracle.ts";
import { installRelocatedProject, publishProjectReview, runProjectReview } from "./project-execution.ts";
import { reviewArtifactBinding } from "../../fixtures/packaged-artifact/review-contributions.ts";
import { reviewCaseNames } from "../../fixtures/packaged-artifact/review-conformance.ts";
import { authoringHostName, authoringKitFiles, authoringKitProfile, authoringLocalPeerNames, type AuthoringKitArchive, type AuthoringKitManifest } from "../../fixtures/packaged-artifact/authoring-kit-profile.ts";

// The kit producer supplies this lexical lazy adapter in the generated bundle.
// Its fixed literal import is outside the authoring use case and runs only after integrity checks.
declare const loadTitleAuthorContract: () => Promise<unknown>;
declare const loadTitleTestCoordinator: () => Promise<unknown>;
declare const expectedTitleRuntimeDigest: string | undefined;

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const usage = "node review-author.mjs --source <project/src> --output <new-result-directory> --tools <native-tools-directory> [--dependency-profile strip-ansi-v1]";

function options() {
  const args = argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage + "\n" +
      "node review-author.mjs --title-profile <discover|describe|create|check|preview|try|update|explain> --scope <scope> --revision <snapshot-revision> [action flags]\n" +
      "Title profile discovers selected title-rule contracts and creates metadata. check --source prepares a TEST candidate; preview, try and update reuse it.\n" +
      "Strict installed-contract check, local TypeScript bundle, pack, signed install, live replacement and orderly restart.\n" +
      "Use a source folder with index.ts and local .ts helpers (32 files / 512 KiB). User package/build scripts are not used. Select the explicit strip-ansi-v1 dependency profile for its reviewed npm closure.");
    return undefined;
  }
  if (args.length !== 6 && args.length !== 8) throw new AuthoringRefusal("usage");
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]!;
    if (!["--source", "--output", "--tools", "--dependency-profile"].includes(key) || values.has(key)) throw new AuthoringRefusal("usage");
    values.set(key, key === "--dependency-profile" ? args[i + 1]! : resolve(args[i + 1]!));
  }
  const profile = values.get("--dependency-profile");
  if (!values.has("--source") || !values.has("--output") || !values.has("--tools") ||
      profile !== undefined && profile !== npmAuthorProfile) throw new AuthoringRefusal("usage");
  return { source: values.get("--source")!, output: values.get("--output")!, tools: values.get("--tools")!,
    ...(profile === undefined ? {} : { dependencyProfile: npmAuthorProfile }) };
}

async function readHostResult(path: string) {
  assert.ok((await lstat(path)).size <= 65_536, "The private Host report exceeds its finite budget");
  const value: unknown = JSON.parse(await readFile(path, "utf8"));
  assert.ok(record(value) && value.profile === authoringKitProfile && (value.status === "passed" || value.status === "failed"));
  return value;
}

async function main() {
  let output: string | undefined;
  let phase = "inputs";
  let hostFailure: Record<string, unknown> | undefined;
  let work: string | undefined;
  let registry: Awaited<ReturnType<typeof createRegistryFixture>> | undefined;
  try {
    const request = options();
    if (request === undefined) return;
    const root = await realpath(dirname(fileURLToPath(import.meta.url)));
    const parent = await realpath(dirname(request.output)).catch((error: unknown) => { throw new AuthoringRefusal("output-unavailable", error); });
    const requestedOutput = join(parent, basename(request.output));
    let source: string | undefined;
    let sourceFailure: AuthoringRefusal | undefined;
    try { source = await realpath(request.source); }
    catch (error) { sourceFailure = new AuthoringRefusal(error instanceof Error && "code" in error && error.code === "ENOENT" ? "source-missing" : "source-unavailable", error); }
    if (source !== undefined && (requestedOutput === source || requestedOutput.startsWith(source + sep))) throw new AuthoringRefusal("output-inside-source");
    await mkdir(requestedOutput).catch((error: unknown) => { throw new AuthoringRefusal("output-unavailable", error); });
    output = requestedOutput;
    if (source === undefined) throw sourceFailure!;
    if (platform !== "linux" || arch !== "x64") throw new AuthoringRefusal("toolchain-mismatch");
    work = await mkdtemp(join(dirname(output), "ef-review-author-work-"));
    const kitBytes = await readFile(join(root, "kit.json")).catch((error: unknown) => { throw new AuthoringRefusal("kit-files-mismatch", error); });
    let kit: AuthoringKitManifest;
    try {
      assert.ok(kitBytes.length <= 32 * 1024);
      kit = JSON.parse(kitBytes.toString("utf8")) as AuthoringKitManifest;
      assert.equal(kit.profile, authoringKitProfile);
      assert.deepEqual(Object.keys(kit.files).sort(), [...authoringKitFiles].sort());
      for (const name of authoringKitFiles) {
        assert.match(kit.files[name], /^sha256:[a-f0-9]{64}$/u);
        assert.equal(sha256(await readFile(join(root, name))), kit.files[name]);
      }
    } catch (error) { throw new AuthoringRefusal("kit-files-mismatch", error); }
    if (process.version !== kit.toolchain.node) throw new AuthoringRefusal("toolchain-mismatch");
    const archives = new Map<string, string>();
    await mkdir(join(work, "archives"));
    async function captureArchive(name: string, item: AuthoringKitArchive) {
      assert.match(item.file, /^[a-z0-9.-]+\.tgz$/u);
      assert.match(item.digest, /^sha256:[a-f0-9]{64}$/u);
      const bytes = await readFile(join(root, "archives", item.file));
      assert.equal(sha256(bytes), item.digest, "Kit archive differs from its captured identity: " + name);
      const path = join(work!, "archives", item.file);
      await writeFile(path, bytes, { flag: "wx" });
      archives.set(name, path);
    }
    let declarations: Buffer;
    try {
      assert.deepEqual(Object.keys(kit.archives).sort(), [...authoringLocalPeerNames, authoringHostName].sort());
      for (const [name, item] of Object.entries(kit.archives)) await captureArchive(name, item);
      await captureArchive(authorName, kit.referenceAuthor);
      declarations = await readFile(join(root, "contributions.json"));
      assert.equal(sha256(declarations), kit.declarations);
    } catch (error) { throw new AuthoringRefusal("kit-archive-mismatch", error); }
    const compiler = join(root, "node_modules", "typescript", "bin", "tsc");
    try {
      for (const name of ["typescript", "esbuild"] as const) {
        const metadata = JSON.parse(await readFile(join(root, "node_modules", name, "package.json"), "utf8")) as { version: string };
        assert.equal(metadata.version, kit.toolchain[name]);
      }
      const selectedPnpm = await runFile("pnpm", ["--version"], { cwd: root, timeout: 30_000 });
      assert.equal("pnpm@" + selectedPnpm.stdout.trim(), kit.toolchain.pnpm);
    } catch (error) { throw new AuthoringRefusal("toolchain-mismatch", error); }
    const pnpm = async (args: readonly string[], cwd: string) => {
      await runFile("pnpm", args, { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
    };
    phase = "compile-and-pack";
    const author = await buildExternalAuthor({ source, project: join(work, "author"), destination: join(work, "author-archives"),
      compiler, contractArchive: archives.get(contractName)!, declarations, pnpm,
      ...(request.dependencyProfile === undefined ? {} : { dependencyProfile: request.dependencyProfile }) });
    const initialSource = (await runNativeFile("tar", ["-xOzf", archives.get(authorName)!, "package/output/index.js"],
      { encoding: "buffer", timeout: 30_000, maxBuffer: 4 * 1024 * 1024 })).stdout;
    assert.notDeepEqual(initialSource, author.source, "The selected replacement profile needs distinct executable bytes");
    const tools = await selectedTools(request.tools).catch((error: unknown) => { throw new AuthoringRefusal("native-tools", error); });
    phase = "signed-artifact";
    const publisher = join(work, "publisher");
    await mkdir(publisher);
    registry = await createRegistryFixture(publisher, tools);
    const contributions: unknown = JSON.parse(declarations.toString("utf8"));
    assert.ok(Array.isArray(contributions) && contributions.length === 2 && record(contributions[0]));
    const annotations = { "dev.extension-foundation.contract": reviewArtifactBinding.contract,
      "dev.extension-foundation.revision": String(reviewArtifactBinding.revision), "dev.extension-foundation.loader": reviewArtifactBinding.loader };
    const publish = async (name: string, body: Buffer | string, id: string, requiredDigest: string | null, values: unknown) => {
      const signed = await registry!.publish(name, typeof body === "string" ? body : body.toString("utf8"), annotations, undefined,
        JSON.stringify({ pluginId: "publisher/fixture/" + id, requiredDigest, contributions: values }));
      return { ...signed, expected: { ...signed.expected, ...reviewArtifactBinding } };
    };
    const base = await publish("review-base", "export function review() { return null; }\nexport function publishFinding() { return false; }\n", "a", null, []);
    const initial = await publish("review-initial", initialSource, "b", base.digest, contributions);
    const replacement = await publish("review-replacement", author.source, "b", base.digest, contributions);
    const incompatible = await publish("review-incompatible", author.source, "b", base.digest,
      [{ ...contributions[0], contract: { id: "document/review-rule", revision: 2 } }, contributions[1]]);
    assert.deepEqual(await readFile(await registry.moduleBlob(initial)), initialSource);
    assert.deepEqual(await readFile(await registry.moduleBlob(replacement)), author.source,
      "The signed replacement must contain exactly the checked and packed executable");
    const stagingRoot = join(work, "staging");
    const checkpointPath = join(work, "disabled-checkpoint.json");
    await mkdir(stagingRoot);
    const inputPath = join(work, "host-inputs.json");
    await writeFile(inputPath, JSON.stringify({ tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot,
      base, initial, replacement, incompatible, checkpointPath, replacementSettings: { limit: 5 },
      restartExpected: expectedReviewCheckpoint(replacement.digest) }), { flag: "wx" });
    async function runHost(restart = false) {
      const resultPath = join(work!, restart ? "restart-result.json" : "host-result.json");
      try {
        await runFile(execPath, [join(root, "run-host.mjs"), inputPath, resultPath, ...(restart ? ["restart"] : [])],
          { cwd: root, timeout: 120_000, maxBuffer: 1024 * 1024 });
      } catch (error) {
        const value = await readHostResult(resultPath).catch(() => undefined);
        if (value?.status === "failed") {
          const native = nativeFailureDiagnostic(JSON.stringify(value.native));
          hostFailure = { phase: value.phase === "conformance" || value.phase === "lifecycle" || value.phase === "restart" ? value.phase : "host",
            ...(typeof value.contractCase === "string" && (reviewCaseNames as readonly string[]).includes(value.contractCase) ? { contractCase: value.contractCase } : {}),
            ...(native === undefined ? {} : { native: JSON.parse(native) as unknown }) };
        }
        throw error;
      }
      const result = await readHostResult(resultPath);
      assert.equal(result.status, "passed", "A child failure record cannot substitute for success");
      return result;
    }
    phase = "installed-host";
    const installed = await runHost();
    const checkpoint = await readFile(checkpointPath);
    phase = "fresh-restart";
    const restart = await runHost(true);
    assert.ok(typeof installed.processId === "number" && typeof restart.processId === "number");
    assert.notEqual(installed.processId, restart.processId, "Restart must run in a different actual Host process");
    assert.deepEqual(await readFile(checkpointPath), checkpoint, "Restart preserves the original checkpoint bytes");
    assert.equal(installed.checkpoint, restart.checkpoint);
    assert.ok(record(installed.conformance) && Array.isArray(installed.conformance.authors));
    const replacementObservation: unknown = installed.conformance.authors[1];
    assert.ok(record(replacementObservation));
    assert.equal(replacementObservation.moduleDigest, author.executable);
    assert.equal(replacementObservation.digest, replacement.digest);
    phase = "editable-project";
    const project = await installRelocatedProject(join(root, "project"), join(work, "project"), pnpm, kit.project);
    assert.deepEqual(project.facts, kit.project, "The independently installed project retains the selected kit source and dependency cohort");
    const projectRequests = await publishProjectReview(registry, initialSource.toString("utf8"), author.source.toString("utf8"), contributions);
    const projectStaging = join(work, "project-staging");
    const projectNative = join(work, "project-native");
    await mkdir(projectStaging);
    await mkdir(projectNative);
    const projectJourney = await runProjectReview(project.directory, { ...projectRequests, tools: { oras: tools.oras, cosign: tools.cosign } },
      projectStaging, projectNative);
    const evidence = { status: "passed", profile: authoringKitProfile, kitManifest: sha256(kitBytes), toolchain: { ...kit.toolchain, node: process.version },
      source: author.capture, compilerConfiguration: author.compilerConfiguration, compilerInputs: author.compilerInputs,
      project: { profile: project.facts.profile, lmu: project.facts.lmu, lock: project.facts.lock, sources: project.facts.sources, journey: projectJourney },
      bundleInputs: author.bundleInputs, ...(author.dependencies === undefined ? {} : { dependencies: author.dependencies }),
      declarations: kit.declarations, archive: author.archiveDigest,
      executable: author.executable, signedArtifact: replacement.digest, installed, restart };
    phase = "cleanup";
    await registry.close();
    registry = undefined;
    const archiveBytes = await readFile(author.archive);
    await rm(work, { recursive: true });
    work = undefined;
    await writeFile(join(output, basename(author.archive)), archiveBytes, { flag: "wx" });
    await writeFile(join(output, "authoring-evidence.json"), JSON.stringify(evidence, null, 2), { flag: "wx" });
    console.log(JSON.stringify({ status: "passed", profile: authoringKitProfile, archive: basename(author.archive), evidence: "authoring-evidence.json" }));
  } catch (error) {
    const reason: AuthoringRefusalReason = error instanceof AuthoringRefusal ? error.reason
      : hostFailure?.contractCase !== undefined ? "semantic-case-failed" : hostFailure?.native !== undefined ? "native-command-failed"
        : phase === "cleanup" ? "cleanup-failed" : "qualification-failed";
    const diagnostic = error instanceof AuthoringRefusal ? error.diagnostic : undefined;
    const failure = { status: "failed", profile: authoringKitProfile, phase, ...hostFailure, reason, action: authoringAction(reason),
      ...(diagnostic === undefined ? {} : { diagnostic }) };
    process.exitCode = 1;
    const retained = output === undefined ? false : await writeFile(join(output, "authoring-failure.json"), JSON.stringify(failure, null, 2), { flag: "wx" }).then(() => true, () => false);
    console.error(JSON.stringify({ ...failure, ...(retained ? { evidence: "authoring-failure.json" } : {}) }));
  } finally {
    if (registry !== undefined) await registry.close();
    if (work !== undefined) await rm(work, { recursive: true });
  }
}

if (import.meta.main && argv[2] === "--title-profile") {
  await runTitleAuthoringAction(dirname(fileURLToPath(import.meta.url)), argv.slice(3), loadTitleAuthorContract, loadTitleTestCoordinator, expectedTitleRuntimeDigest)
    .then(result => {
      console.log(JSON.stringify(result));
      if (result.status === "refused" || result.status === "unknown") process.exitCode = 1;
    })
    .catch(() => {
      process.exitCode = 1;
      console.error(JSON.stringify({ status: "refused", profile: "title-rule-authoring-test-v1", reason: "authoring-input-or-integrity-failed" }));
    });
} else if (import.meta.main) await main().catch(() => {
  process.exitCode = 1;
  console.error(JSON.stringify({ status: "failed", profile: authoringKitProfile, phase: "cleanup",
    reason: "cleanup-failed", action: authoringAction("cleanup-failed") }));
});
