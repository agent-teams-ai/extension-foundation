import assert from "node:assert/strict";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { checkInstalledProject, copyProjectKit, type ProjectKit } from "./project-packet.ts";
import type { Pnpm } from "./author-project.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { createRegistryFixture, SignedFixture } from "./registry-fixture.ts";
import { projectKitProfile, projectLmuDigest, projectLmuVersion, type ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

type ProjectBinding = { readonly publisher: string; readonly id: string; readonly version: string;
  readonly target: string; readonly digest: string; readonly role: "review" | "quota" | "artifact-only" };
export interface ProjectRequests {
  readonly tools: { readonly oras: { readonly path: string; readonly digest: string }; readonly cosign: { readonly path: string; readonly digest: string } };
  readonly base: SignedFixture;
  readonly initial: SignedFixture;
  readonly replacement: SignedFixture;
  readonly bindings: readonly ProjectBinding[];
  readonly multi: { readonly initial: SignedFixture; readonly replacement: SignedFixture; readonly quota: SignedFixture;
    readonly bindings: readonly ProjectBinding[] };
}

/** Actual signed release manifests join the existing author bytes to the actual planner. */
export async function publishProjectReview(registry: Awaited<ReturnType<typeof createRegistryFixture>>,
  initialSource: string, replacementSource: string, contributions: unknown): Promise<Omit<ProjectRequests, "tools">> {
  const publisher = "publisher/fixture";
  const target = "node/linux/x64";
  const abi = { contract: "document/review-rule", revision: 2, loader: "document-review-v2" };
  const publish = async (name: string, id: string, version: string, body: string, requiredDigest: string | null, values: unknown,
    profile: "paired" | "review-only" | "quota" = "paired") => {
    const provider = requiredDigest !== null;
    const selectedAbi = profile === "quota" ? { contract: "scheduler/quota", revision: 1, loader: "scheduler-quota-v1" } : abi;
    const annotations = Object.fromEntries(Object.entries(selectedAbi).map(([key, value]) => ["dev.extension-foundation." + key, String(value)]));
    const extensions = [{ point: "document/review", revision: 1, operation: "add" },
      { point: "scheduler/admission", revision: 1, operation: "add" }];
    const selectedExtensions = profile === "review-only" ? extensions.slice(0, 1) : profile === "quota" ? extensions.slice(1) : extensions;
    const manifest = JSON.stringify({ publisher, id, version, target,
      requires: provider ? [{ id: publisher + "/a", range: "1.0.0" }] : [], host: [], peers: [], optional: [], provides: [],
      extensions: provider ? selectedExtensions : [], permissions: [] });
    const signed = await registry.publish(name, body, annotations, undefined,
      JSON.stringify({ pluginId: id, requiredDigest, contributions: values }), manifest);
    return { ...signed, expected: { ...signed.expected, ...selectedAbi } };
  };
  const base = await publish("project-base", publisher + "/a", "1.0.0", "export const metadataOnly = true;\n", null, []);
  const initial = await publish("project-initial", publisher + "/b", "1.0.0", initialSource, base.digest, contributions);
  const replacement = await publish("project-replacement", publisher + "/b", "2.0.0", replacementSource, base.digest, contributions);
  const bindings = [
    { publisher, id: publisher + "/a", version: "1.0.0", target, digest: base.digest, role: "artifact-only" as const },
    { publisher, id: publisher + "/b", version: "1.0.0", target, digest: initial.digest, role: "review" as const },
    { publisher, id: publisher + "/b", version: "2.0.0", target, digest: replacement.digest, role: "review" as const },
  ];
  assert.ok(Array.isArray(contributions) && contributions.length === 2);
  const declared: readonly unknown[] = contributions;
  const multiInitial = await publish("project-multi-initial", publisher + "/b", "1.0.0", initialSource, base.digest, [declared[0]], "review-only");
  const multiReplacement = await publish("project-multi-replacement", publisher + "/b", "2.0.0", replacementSource, base.digest, [declared[0]], "review-only");
  // The independently authored alternate executable supplies a separate signed Quota-only declaration.
  const quota = await publish("project-multi-quota", publisher + "/c", "1.0.0", replacementSource, base.digest, [declared[1]], "quota");
  const multiBindings: readonly ProjectBinding[] = [
    { publisher, id: publisher + "/a", version: "1.0.0", target, digest: base.digest, role: "artifact-only" },
    { publisher, id: publisher + "/b", version: "1.0.0", target, digest: multiInitial.digest, role: "review" },
    { publisher, id: publisher + "/b", version: "2.0.0", target, digest: multiReplacement.digest, role: "review" },
    { publisher, id: publisher + "/c", version: "1.0.0", target, digest: quota.digest, role: "quota" },
  ];
  return { base, initial, replacement, bindings, multi: { initial: multiInitial, replacement: multiReplacement, quota, bindings: multiBindings } };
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
          ? /at observeProjectReview \([^\r\n]*\/qualification\/project-consumer\.js:(\d{1,5}):\d+\)/u.exec(error.stderr) : null;
        if (location !== null) throw new Error("project-review-consumer-failed-at-line-" + location[1], { cause: error });
        throw error;
      });
    assert.equal(result.stderr, "");
    const evidence: unknown = JSON.parse(result.stdout);
    assert.ok(evidence !== null && typeof evidence === "object" && "pid" in evidence && "observed" in evidence);
    assert.ok(typeof evidence.pid === "number" && Number.isSafeInteger(evidence.pid) && evidence.pid > 0);
    assert.deepEqual(await readdir(stagingRoot), [], "The actual project drains every captured native artifact staging directory");
    return { ...evidence, compilerInputs: files.filter(file => !file.includes(sep + "node_modules" + sep)).map(file => file.slice(directory.length + 1)) };
  } finally { await rm(inputPath); }
}

/** Relocate the retained source packet outside the kit; original TEST dependencies cannot satisfy it. */
export async function installRelocatedProject(source: string, destination: string, pnpm: Pnpm, expected: ProjectKitEvidence): Promise<ProjectKit> {
  const facts = JSON.parse(await readFile(join(source, "project.json"), "utf8")) as ProjectKitEvidence;
  assert.deepEqual(facts, expected, "The selected packet identity must match before any installation");
  assert.equal(facts.profile, projectKitProfile);
  assert.deepEqual(facts.lmu, { version: projectLmuVersion, sha256: "sha256:" + projectLmuDigest });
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
