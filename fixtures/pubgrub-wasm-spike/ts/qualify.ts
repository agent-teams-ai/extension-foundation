import assert from "node:assert/strict";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { build } from "esbuild";
import { parse as parseYaml } from "yaml";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { qualifyBrowser } from "./browser.ts";
import { preparePortableBrowserConsumer } from "./portable-consumer.ts";
import { prepareDurableBrowserConsumer } from "./durable-browser-consumer.ts";
import { assertCorePeer, publishedPackArguments } from "../../../architecture/checks/plugin-qualification/core-peer.ts";

function object(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageRoot = resolve(root, "../../packages/artifact-planner");
const plannerVersion = String(object(JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8"))).version);
const plannerArchiveName = `extension-foundation-artifact-planner-${plannerVersion}.tgz`;
const coreRoot = resolve(root, "../../packages/core");
const coreVersion = String(object(JSON.parse(await readFile(join(coreRoot, "package.json"), "utf8"))).version);
const coreArchiveName = `extension-foundation-core-${coreVersion}.tgz`;
const executor = createProcessExecutor(createNodeProcessAdapter());
const packageDirectory = process.env["EF_QUALIFICATION_ARTIFACT_DIR"] ?? join(root, "artifacts");
if (!isAbsolute(packageDirectory)) throw new Error("planner-artifact-directory-invalid");
await mkdir(packageDirectory, { recursive: true });
await mkdir(join(root, "results"), { recursive: true });
const consumer = await mkdtemp(join(tmpdir(), "ef-planner-consumer-"));
try {
  const selected = process.env["EF_PLANNER_INPUT_ARCHIVE"];
  let archive: string;
  if (selected !== undefined) {
    if (!isAbsolute(selected) || basename(selected) !== plannerArchiveName) {
      throw new Error("planner-input-archive-identity-invalid");
    }
    archive = join(packageDirectory, basename(selected));
    if (resolve(selected) !== resolve(archive)) await copyFile(selected, archive);
  } else {
    archive = join(packageDirectory, plannerArchiveName);
    await rm(archive, { force: true });
    const packed = await executor.run({ command: "pnpm", args: ["pack", "--pack-destination", packageDirectory],
      cwd: packageRoot, timeoutMs: 660_000, strictUtf8: true });
    if (packed.exitCode !== 0 || packed.signal !== null) throw new Error("private-planner-pack-failed");
  }
  const coreArchive = join(packageDirectory, coreArchiveName);
  if (selected !== undefined) {
    const selectedCore = join(dirname(selected), coreArchiveName);
    if (resolve(selectedCore) !== resolve(coreArchive)) await copyFile(selectedCore, coreArchive);
  } else {
    await rm(coreArchive, { force: true });
    const packedCore = await executor.run({ command: "pnpm", args: ["pack", "--pack-destination", packageDirectory, ...publishedPackArguments],
      cwd: coreRoot, timeoutMs: 60000, strictUtf8: true });
    if (packedCore.exitCode !== 0 || packedCore.signal !== null) throw new Error("planner-core-pack-failed");
  }
  const coreArchiveSha256 = createHash("sha256").update(await readFile(coreArchive)).digest("hex");
  const archiveSha256 = createHash("sha256").update(await readFile(archive)).digest("hex");
  await writeFile(join(consumer, "package.json"), JSON.stringify({ name: "isolated-ef-planner-consumer", private: true, type: "module" }) + "\n");
  const metadataCache = join(consumer, "npm-cache");
  await mkdir(metadataCache);
  assert.deepEqual(await readdir(metadataCache), []);
  const metadata = await executor.run({ command: "npm", args: ["install", "--package-lock-only", "--ignore-scripts",
    "--no-audit", "--no-fund", "--cache", metadataCache, archive, coreArchive], cwd: consumer, timeoutMs: 60_000, strictUtf8: true });
  if (metadata.exitCode !== 0 || metadata.signal !== null) throw new Error("isolated-planner-metadata-failed");
  const reviewed = object(parseYaml(await readFile(resolve(root, "../../pnpm-lock.yaml"), "utf8")));
  const lock = object(JSON.parse(await readFile(join(consumer, "package-lock.json"), "utf8")));
  assert.equal(lock["lockfileVersion"], 3);
  const entries = object(lock["packages"]);
  assert.deepEqual(Object.keys(entries).sort(), ["", "node_modules/@extension-foundation/artifact-planner", "node_modules/@extension-foundation/core", "node_modules/semver", "node_modules/typebox"]);
  const own = object(entries["node_modules/@extension-foundation/artifact-planner"]);
  assert.equal(own["integrity"], "sha512-" + createHash("sha512").update(await readFile(archive)).digest("base64"));
  assert.deepEqual(own["dependencies"], { "@extension-foundation/core": coreVersion, semver: "7.8.5" });
  const resolvedCore = object(entries["node_modules/@extension-foundation/core"]);
  assert.equal(resolvedCore["version"], coreVersion);
  assert.equal(resolvedCore["integrity"], "sha512-" + createHash("sha512").update(await readFile(coreArchive)).digest("base64"));
  assert.deepEqual(resolvedCore["dependencies"], { typebox: "1.4.12" });
  assertCorePeer(resolvedCore);
  const resolvedTypebox = object(entries["node_modules/typebox"]);
  const approvedTypebox = object(object(object(reviewed["packages"])["typebox@1.4.12"])["resolution"]);
  assert.equal(resolvedTypebox["version"], "1.4.12");
  assert.equal(typeof approvedTypebox["integrity"], "string");
  assert.equal(resolvedTypebox["integrity"], approvedTypebox["integrity"]);
  assert.deepEqual(object(object(reviewed["snapshots"])["typebox@1.4.12"]), {});
  for (const edge of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    assert.equal(resolvedTypebox[edge], undefined);
  }
  const resolvedSemver = object(entries["node_modules/semver"]);
  const plannerDependencies = object(object(object(reviewed["importers"])["packages/artifact-planner"])["dependencies"]);
  assert.equal(object(plannerDependencies["semver"])["version"], "7.8.5");
  const approvedSemver = object(object(object(reviewed["packages"])["semver@7.8.5"])["resolution"]);
  const approvedEdges = object(object(reviewed["snapshots"])["semver@7.8.5"]);
  assert.equal(resolvedSemver["version"], "7.8.5");
  assert.equal(typeof approvedSemver["integrity"], "string");
  assert.equal(resolvedSemver["integrity"], approvedSemver["integrity"]);
  for (const edge of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    assert.deepEqual(resolvedSemver[edge], approvedEdges[edge]);
  }
  const installation = await executor.run({ command: "npm", args: ["ci", "--ignore-scripts", "--no-audit", "--no-fund",
    "--omit=dev", "--cache", metadataCache], cwd: consumer, timeoutMs: 60_000, strictUtf8: true });
  if (installation.exitCode !== 0 || installation.signal !== null) throw new Error("isolated-planner-archive-install-failed");
  const installed = (await readdir(join(consumer, "node_modules"))).filter(name => !name.startsWith(".")).sort();
  if (JSON.stringify(installed) !== JSON.stringify(["@extension-foundation", "semver", "typebox"])) {
    throw new Error("unexpected-planner-runtime-dependency");
  }
  const scope = await readdir(join(consumer, "node_modules/@extension-foundation"));
  const manifest: unknown = JSON.parse(await readFile(join(consumer, "node_modules/@extension-foundation/artifact-planner/package.json"), "utf8"));
  const semver: unknown = JSON.parse(await readFile(join(consumer, "node_modules/semver/package.json"), "utf8"));
  if (JSON.stringify(scope.sort()) !== JSON.stringify(["artifact-planner", "core"]) || typeof manifest !== "object" || manifest === null
    || !("name" in manifest) || manifest.name !== "@extension-foundation/artifact-planner" || !("version" in manifest) || manifest.version !== plannerVersion
    || typeof semver !== "object" || semver === null || !("version" in semver) || semver.version !== "7.8.5") {
    throw new Error("installed-planner-identity-invalid");
  }
  await writeFile(join(consumer, "contract.ts"), [
    'import { createArtifactPlanner, artifactPlannerPolicy, readReleaseManifest, type PlannerInput, type PlanResult, type ArtifactPlanner, type OptionalBinding } from "@extension-foundation/artifact-planner";',
    'export const invoke = async (bytes: Uint8Array<ArrayBuffer>, input: PlannerInput): Promise<PlanResult> => (await createArtifactPlanner(bytes)).plan(input);',
    'export const identity: string = artifactPlannerPolicy;',
    'export const decoded = readReleaseManifest;',
    'export function providerIdentity(binding: OptionalBinding): string | undefined {',
    '  const provider = binding.provider;',
    '  if (provider === undefined) return undefined;',
    '  return provider.kind === "host" ? "Host" : provider.id;',
    '}',
    '// @ts-expect-error v2 provider results distinguish Host and plugin identities.',
    'export const legacyProvider: OptionalBinding = { owner: "consumer", capability: "owner/api", status: "bound", provider: "Host" };',
    'export function retainedProvider(binding: OptionalBinding): void {',
    '  if (binding.provider?.kind === "plugin") {',
    '    // @ts-expect-error The selected provider identity is readonly.',
    '    binding.provider.id = "replacement";',
    '  }',
    '}',
    '// @ts-expect-error The solver ABI is private.',
    'import type { Engine } from "@extension-foundation/artifact-planner";',
    '// @ts-expect-error The instance exposes no raw solver.',
    'export const hidden = (planner: ArtifactPlanner) => planner.engine;',
    "",
  ].join("\n"));
  await writeFile(join(consumer, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true,
    module: "NodeNext", moduleResolution: "NodeNext", target: "ES2024", lib: ["ES2024"], types: [] }, files: ["contract.ts"] }) + "\n");
  const declarations = await executor.run({ command: process.execPath,
    args: [join(root, "node_modules/typescript/bin/tsc"), "--project", join(consumer, "tsconfig.json")], cwd: consumer, timeoutMs: 60_000, strictUtf8: true });
  if (declarations.exitCode !== 0) throw new Error("isolated-planner-declarations-failed");
  await build({ absWorkingDir: root, entryPoints: ["ts/packed-node.ts", "ts/worker-node.ts"], outdir: consumer,
    bundle: true, format: "esm", platform: "node", target: "node24", external: ["@extension-foundation/artifact-planner"] });
  // The check after publication must expect the same exports; a difference there is found too late.
  const surface = '["affectedChain", "artifactPlannerPolicy", "createArtifactPlanner", "readReleaseManifest", "releaseFrom", "releaseManifest"]';
  const registryConsumer = await readFile(join(root, "../../architecture/tooling/npm-release/registry-consumer.ts"), "utf8");
  if (!registryConsumer.includes(`Object.keys(planner).sort(), ${surface}`)) throw new Error("registry-consumer-planner-exports-differ");
  await writeFile(join(consumer, "node-bootstrap.js"), [
    'import assert from "node:assert/strict";',
    'const originalCompile = WebAssembly.compile;',
    'const originalFetch = globalThis.fetch;',
    'Object.defineProperty(WebAssembly, "compile", { configurable: true, writable: true, value: () => { throw new Error("import-compiled-wasm"); } });',
    'globalThis.fetch = () => { throw new Error("import-started-network"); };',
    'const api = await import("@extension-foundation/artifact-planner");',
    'Object.defineProperty(WebAssembly, "compile", { configurable: true, writable: true, value: originalCompile });',
    'globalThis.fetch = originalFetch;',
    `assert.deepEqual(Object.keys(api).sort(), ${surface});`,
    'assert.equal(api.artifactPlannerPolicy, "extension.artifact-planning/v3");',
    'await assert.rejects(api.createArtifactPlanner(new Uint8Array([0])), WebAssembly.CompileError);',
    'const { runNode } = await import("./packed-node.js");',
    'await runNode(api, new URL(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")), () => import("@extension-foundation/artifact-planner/dist/features/artifact-planning/engine.js"));',
    "",
  ].join("\n"));
  await writeFile(join(consumer, "worker-bootstrap.js"), [
    'import * as api from "@extension-foundation/artifact-planner";',
    'import { runWorker } from "./worker-node.js";',
    'await runWorker(api, new URL(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")));',
    "",
  ].join("\n"));
  const executed = await executor.run({ command: process.execPath, args: [join(consumer, "node-bootstrap.js")], cwd: consumer,
    timeoutMs: 60_000, strictUtf8: true });
  if (executed.exitCode !== 0) throw new Error("isolated-planner-runtime-failed");
  const node: unknown = JSON.parse(await readFile(join(consumer, "packed-node.json"), "utf8"));
  const result: { archive: string; archiveSha256: string; coreArchive: string; coreArchiveSha256: string; runtimeDependencies: readonly string[]; dependencyIntegrity: string;
    isolatedDeclarations: string; inertImport: string; invalidWasmRejected: boolean; node: unknown; browser: object } = { archive: basename(archive), archiveSha256, coreArchive: basename(coreArchive), coreArchiveSha256, runtimeDependencies: ["@extension-foundation/core@" + coreVersion, "semver@7.8.5"], dependencyIntegrity: "reviewed locked bytes and closed graph", isolatedDeclarations: "passed",
    inertImport: "passed", invalidWasmRejected: true, node, browser: { status: "not-run", reason: "separate browser execution required" } };
  await writeFile(join(root, "results/packed.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(executed.stdout);
  if (!process.argv.includes("--node-only")) {
    try {
      const portable = await preparePortableBrowserConsumer(root, packageDirectory);
      try {
        const durable = await prepareDurableBrowserConsumer(root, packageDirectory);
        try { result.browser = await qualifyBrowser(root, consumer, portable, durable); }
        finally { await durable.dispose(); }
      } finally { await portable.dispose(); }
    }
    catch (cause) {
      result.browser = { status: "failed", error: cause instanceof Error ? cause.message : String(cause) };
      await writeFile(join(root, "results/packed.json"), JSON.stringify(result, null, 2) + "\n");
      throw cause;
    }
  }
  const encoded = JSON.stringify(result, null, 2) + "\n";
  await writeFile(join(root, "results/packed.json"), encoded);
  await writeFile(join(packageDirectory, "artifact-planner-journey.json"), encoded);
  console.log(JSON.stringify({ archive, sha256: archiveSha256, isolatedDeclarations: "passed", browser: result.browser }));
} finally { await rm(consumer, { recursive: true, force: true }); }
