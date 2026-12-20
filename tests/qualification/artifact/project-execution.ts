import assert from "node:assert/strict";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { checkInstalledProject, copyProjectKit, type ProjectKit } from "./project-packet.ts";
import type { Pnpm } from "./author-project.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { createRegistryFixture, SignedFixture } from "./registry-fixture.ts";
import { titleKitProfile, titleLmuDigest, titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";
import { projectKitProfile, projectLmuDigest, projectLmuVersion, type ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

// Retained from the successful main producer, not rebuilt from the current author source.
// The archive did not retain the old registry/signature, so the exact old module is re-signed
// for this isolated fixture. The new OCI digest is deliberately not the old OCI identity.
const historicalReview = Object.freeze({
  "source": "246fb4b1fd34623d2733ad72d7640e7318384c5d",
  "run": 49047313705,
  "artifact": 16647558246,
  "artifactZip": "sha256:d642120ef34e6e9cc8cb7628792d7a3b844288aa638ec512dcad08d837c6a7b4",
  "authorArchive": "sha256:d364aeb0c7ee5f22470064cf2288d23f2c3a3e09d0645d05dbfcbd9c496ba640",
  "semanticContractArchive": "sha256:fab6518b74c93677d34553efc870188dde6df178fa9d7f80620af0ad6acf1f08",
  "executable": "sha256:3646459cf41b2c44e7bf81904ca8e71e3181eb7d586d37101a698c2a987885a9",
  "declarations": "sha256:11ca6c44f5e5edb73d704dfdd54c59e1ae853880b19b4d2d39e11162933f6c5b",
  "previousSignedArtifact": "sha256:d0f13376400a12892d5c9a78b8647d1d2f5881c073de83d414ddccb8831e20f2"
});
const historicalReviewExecutable = "// TEST instrumentation observes actual evaluation of these independently packed bytes.\nconst witness = globalThis.efReviewWitness;\nif (witness !== undefined)\n    witness.evaluations++;\n/** Independent author: type-only contract, no Host or private implementation import. */\nexport const review = (title, settings, format) => {\n    if (title.length <= settings.limit)\n        return null;\n    const finding = `Title length ${title.length} exceeds ${settings.limit}`;\n    return format === undefined ? finding : format(finding);\n};\nexport const admitQueue = (queue, occupied, settings) => ({\n    allowed: settings.queues.includes(queue) && occupied < settings.capacity,\n    free: settings.capacity - occupied,\n});\nexport const publishFinding = (finding, receive) => {\n    const accepted = receive(finding);\n    if (accepted && witness !== undefined)\n        witness.effects++;\n    return accepted;\n};\n";
const historicalReviewDeclarations = "[{\"schemaVersion\":2,\"id\":\"document/title-length\",\"extensionPoint\":{\"id\":\"document/review\",\"revision\":1},\"contract\":{\"id\":\"document/review-rule\",\"revision\":1},\"operation\":\"add\",\"required\":true,\"payload\":{\"limit\":80}},{\"schemaVersion\":2,\"id\":\"account/review-budget\",\"extensionPoint\":{\"id\":\"scheduler/admission\",\"revision\":1},\"contract\":{\"id\":\"scheduler/quota\",\"revision\":5},\"operation\":\"add\",\"required\":true,\"payload\":{\"capacity\":8,\"queues\":[\"review\",\"export\"]}}]";

type ProjectBinding = { readonly publisher: string; readonly id: string; readonly version: string;
  readonly target: string; readonly digest: string; readonly role: "review" | "quota" | "artifact-only" };
export interface ProjectRequests {
  readonly tools: { readonly oras: { readonly path: string; readonly digest: string }; readonly cosign: { readonly path: string; readonly digest: string } };
  readonly optionalMetadata: SignedFixture;
  readonly base: SignedFixture;
  readonly initial: SignedFixture;
  readonly replacement: SignedFixture;
  readonly bindings: readonly ProjectBinding[];
  readonly compatibility: typeof historicalReview & { readonly currentAuthoredReference: string };
  readonly multi: { readonly initial: SignedFixture; readonly replacement: SignedFixture; readonly quota: SignedFixture;
    readonly bindings: readonly ProjectBinding[] };
  readonly sharedUpdate: { readonly base: SignedFixture; readonly review: SignedFixture; readonly quota: SignedFixture;
    readonly mismatchedReview: SignedFixture; readonly bindings: readonly ProjectBinding[] };
}

/** Actual signed release manifests join the existing author bytes to the actual planner. */
export async function publishProjectReview(registry: Awaited<ReturnType<typeof createRegistryFixture>>,
  initialSource: string, replacementSource: string, contributions: unknown): Promise<Omit<ProjectRequests, "tools">> {
  const publisher = "publisher/fixture";
  const target = "node/linux/x64";
  const abi = { contract: "document/review-rule", revision: 2, loader: "document-review-v2" };
  const publish = async (name: string, id: string, version: string, body: string, requiredDigest: string | null, values: unknown,
    profile: "paired" | "review-only" | "quota" = "paired", requiredVersion = "1.0.0") => {
    const provider = requiredDigest !== null;
    const selectedAbi = profile === "quota" ? { contract: "scheduler/quota", revision: 1, loader: "scheduler-quota-v1" } : abi;
    const annotations = Object.fromEntries(Object.entries(selectedAbi).map(([key, value]) => ["dev.extension-foundation." + key, String(value)]));
    assert.ok(Array.isArray(values));
    const pointRequirements = values.map(value => ({ contributionId: value.id, owner: { kind: "host" },
      point: value.extensionPoint.id, revision: value.extensionPoint.revision, operation: value.operation,
      dataContract: value.contract.id, dataRevision: value.contract.revision, optional: !value.required }));
    const manifest = JSON.stringify({ publisher, id, version, target,
      requires: provider ? [{ id: publisher + "/a", range: requiredVersion }] : [], host: [], peers: [], optional: [], provides: [],
      pointOffers: [], pointRequirements, permissions: [] });
    const signed = await registry.publish(name, body, annotations, undefined,
      JSON.stringify({ pluginId: id, requiredDigest, contributions: values }), manifest);
    return { ...signed, expected: { ...signed.expected, ...selectedAbi } };
  };
  const base = await publish("project-base", publisher + "/a", "1.0.0", "export const metadataOnly = true;\n", null, []);
  assert.equal(sha256(Buffer.from(historicalReviewExecutable)), historicalReview.executable);
  assert.equal(sha256(Buffer.from(historicalReviewDeclarations)), historicalReview.declarations);
  const oldContributions: unknown = JSON.parse(historicalReviewDeclarations);
  assert.ok(Array.isArray(oldContributions) && oldContributions.length === 2);
  const initial = await publish("project-initial", publisher + "/b", "1.0.0", historicalReviewExecutable, base.digest, oldContributions);
  assert.equal(sha256(await readFile(await registry.moduleBlob(initial))), historicalReview.executable);
  const replacement = await publish("project-replacement", publisher + "/b", "2.0.0", replacementSource, base.digest, contributions);
  const bindings = [
    { publisher, id: publisher + "/a", version: "1.0.0", target, digest: base.digest, role: "artifact-only" as const },
    { publisher, id: publisher + "/b", version: "1.0.0", target, digest: initial.digest, role: "review" as const },
    { publisher, id: publisher + "/b", version: "2.0.0", target, digest: replacement.digest, role: "review" as const },
  ];
  assert.ok(Array.isArray(contributions) && contributions.length === 2);
  const declared: readonly unknown[] = contributions;
  const multiInitial = await publish("project-multi-initial", publisher + "/b", "1.0.0", historicalReviewExecutable, base.digest, [oldContributions[0]], "review-only");
  assert.equal(sha256(await readFile(await registry.moduleBlob(multiInitial))), historicalReview.executable);
  const multiReplacement = await publish("project-multi-replacement", publisher + "/b", "2.0.0", replacementSource, base.digest, [declared[0]], "review-only");
  // The independently authored alternate executable supplies a separate signed Quota-only declaration.
  const quota = await publish("project-multi-quota", publisher + "/c", "1.0.0", replacementSource, base.digest, [declared[1]], "quota");
  const multiBindings: readonly ProjectBinding[] = [
    { publisher, id: publisher + "/a", version: "1.0.0", target, digest: base.digest, role: "artifact-only" },
    { publisher, id: publisher + "/b", version: "1.0.0", target, digest: multiInitial.digest, role: "review" },
    { publisher, id: publisher + "/b", version: "2.0.0", target, digest: multiReplacement.digest, role: "review" },
    { publisher, id: publisher + "/c", version: "1.0.0", target, digest: quota.digest, role: "quota" },
  ];
  // Separate campaign: the new common inert dependency requires new signed provider releases.
  // The deliberately mismatched provider is genuinely signed, but its metadata still binds the old digest.
  const nextBase = await publish("project-shared-base-next", publisher + "/a", "2.0.0",
    "export const metadataOnly = true;\nexport const dependencyRevision = 2;\n", null, []);
  const nextReview = await publish("project-shared-review-next", publisher + "/b", "3.0.0",
    replacementSource, nextBase.digest, [declared[0]], "review-only", "2.0.0");
  const nextQuota = await publish("project-shared-quota-next", publisher + "/c", "2.0.0",
    replacementSource, nextBase.digest, [declared[1]], "quota", "2.0.0");
  const mismatchedReview = await publish("project-shared-review-mismatched", publisher + "/b", "3.1.0",
    replacementSource, base.digest, [declared[0]], "review-only", "2.0.0");
  const sharedBindings: readonly ProjectBinding[] = [
    { publisher, id: publisher + "/a", version: "2.0.0", target, digest: nextBase.digest, role: "artifact-only" },
    { publisher, id: publisher + "/b", version: "3.0.0", target, digest: nextReview.digest, role: "review" },
    { publisher, id: publisher + "/c", version: "2.0.0", target, digest: nextQuota.digest, role: "quota" },
    { publisher, id: publisher + "/b", version: "3.1.0", target, digest: mismatchedReview.digest, role: "review" },
  ];
  const optionalMetadata = await publish("project-optional-metadata", publisher + "/optional", "1.0.0", initialSource, null,
    [{ schemaVersion: 2, id: "optional/title-check", extensionPoint: { id: "document/optional-review", revision: 1 },
      contract: { id: "document/review-rule", revision: 1 }, operation: "add", required: false, payload: { limit: 80 } }]);
  return { optionalMetadata, base, initial, replacement, bindings,
    compatibility: { ...historicalReview, currentAuthoredReference: sha256(Buffer.from(initialSource)) },
    multi: { initial: multiInitial, replacement: multiReplacement, quota, bindings: multiBindings },
    sharedUpdate: { base: nextBase, review: nextReview, quota: nextQuota, mismatchedReview, bindings: sharedBindings } };
}

/** Original signed registry stays alive while an independent Node process runs editable project sources. */
export async function runProjectReview(directory: string, requests: ProjectRequests, stagingRoot: string, nativeDirectory: string) {
  const files = await checkInstalledProject(directory);
  const compiler = join(directory, "node_modules/typescript/bin/tsc");
  const compiled = await runFile(execPath, [compiler, "--project", "qualification/tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ok(compiled.stdout.trim().split(/\r?\n/u).every(file => file.startsWith(directory + sep)));
  const inputPath = join(directory, "qualification-inputs.json");
  await writeFile(inputPath, JSON.stringify({ ...requests, stagingRoot, directory: nativeDirectory }), { flag: "wx" });
  try {
    const code = 'import { readFile } from "node:fs/promises"; ' +
      'import { observeProjectReview } from "./qualification-output/qualification/project-consumer.js"; ' +
      'const input = JSON.parse(await readFile("qualification-inputs.json", "utf8")); ' +
      'console.log(JSON.stringify({ pid: process.pid, observed: await observeProjectReview(input) }));';
    const result = await runFile(execPath, ["--input-type=module", "-e", code], { cwd: directory, timeout: 120_000, maxBuffer: 1024 * 1024 })
      .catch((error: unknown) => {
        // Report only the known harness location; captured output, paths and candidate diagnostics stay private.
        const location = error instanceof Error && "stderr" in error && typeof error.stderr === "string"
          ? /(?:^|\n)[ \t]*at (?:async )?(?:observeProjectReview|observeSharedDependencyUpdate|observeMultiLifecycle|selectMultiProjectCandidates) \([^\r\n]*\/qualification\/project-consumer\.js:(\d{1,5}):\d+\)\r?$/mu.exec(error.stderr) : null;
        if (location !== null) throw new Error("project-review-consumer-failed-at-line-" + location[1], { cause: error });
        throw error;
      });
    assert.equal(result.stderr, "");
    const evidence: unknown = JSON.parse(result.stdout);
    assert.ok(evidence !== null && typeof evidence === "object" && "pid" in evidence && "observed" in evidence);
    assert.ok(typeof evidence.pid === "number" && Number.isSafeInteger(evidence.pid) && evidence.pid > 0);
    assert.deepEqual(await readdir(stagingRoot), [], "The actual project drains every captured native artifact staging directory");
    const editableSources = files.filter(file => file.startsWith(join(directory, "src") + sep) && file.endsWith(".ts"));
    const editableNonblankLines = (await Promise.all(editableSources.map(file => readFile(file, "utf8"))))
      .reduce((total, source) => total + source.split(/\r?\n/u).filter(line => line.trim().length > 0).length, 0);
    return { ...evidence, compilerInputs: files.filter(file => !file.includes(sep + "node_modules" + sep)).map(file => file.slice(directory.length + 1)),
      developerEvidence: { editableFiles: editableSources.length, editableNonblankLines, strictInstalledDeclarations: true,
        generatedSourcePacket: true, humanTimeToFirstPluginMeasured: false } };
  } finally { await rm(inputPath); }
}

/** Relocate the retained source packet outside the kit; original TEST dependencies cannot satisfy it. */
export async function installRelocatedProject(source: string, destination: string, pnpm: Pnpm, expected: ProjectKitEvidence): Promise<ProjectKit> {
  const facts = JSON.parse(await readFile(join(source, "project.json"), "utf8")) as ProjectKitEvidence;
  assert.deepEqual(facts, expected, "The selected packet identity must match before any installation");
  assert.ok(facts.profile === projectKitProfile || facts.profile === titleKitProfile);
  assert.deepEqual(facts.lmu, facts.profile === titleKitProfile
    ? { version: titleLmuVersion, sha256: "sha256:" + titleLmuDigest }
    : { version: projectLmuVersion, sha256: "sha256:" + projectLmuDigest });
  for (const [file, digest] of Object.entries({ ...facts.sources, ...facts.files })) {
    assert.match(file, /^(?:src\/[a-z-]+\.ts|qualification\/[a-z.-]+|[A-Za-z.-]+)$/u);
    assert.equal(sha256(await readFile(join(source, file))), digest);
  }
  for (const archive of Object.values(facts.archives)) {
    assert.match(archive.file, /^[a-z0-9.-]+\.tgz$/u);
    assert.equal(sha256(await readFile(join(source, "archives", archive.file))), archive.digest);
  }
  await copyProjectKit({ directory: source, facts }, destination);
  const frozenLock = await readFile(join(destination, "pnpm-lock.yaml"));
  await pnpm(["install", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], destination);
  assert.deepEqual(await readFile(join(destination, "pnpm-lock.yaml")), frozenLock);
  return { directory: destination, facts };
}
