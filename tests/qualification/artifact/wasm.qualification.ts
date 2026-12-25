import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, sep } from "node:path";
import { arch, env, execPath, platform } from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { WasmCaptureInputs, captureWasm } from "../../fixtures/packaged-artifact/wasm-consumer.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";
import { createRegistryFixture } from "./registry-fixture.ts";
import { qualifyNativeWasm } from "./wasm-execution.ts";
import { qualifiedArchiveName } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const names = ["sum", "fuel", "wrong-export", "wrong-signature", "forbidden-import", "start", "initialize", "ctors",
  "hs-init", "entry-start", "nonzero-status", "wrong-output", "float", "memory", "malformed"];

async function pnpm(args: readonly string[], cwd: string): Promise<void> {
  if (env.EF_QUALIFICATION_INPUT_ARCHIVE !== undefined) {
    await runFile("pnpm", [...args], { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  } else {
    const cli = env.npm_execpath;
    assert.ok(cli && isAbsolute(cli), "Run the producer through the pinned pnpm command");
    await runFile(execPath, [cli, ...args], { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  }
}

async function readCorpus(directory: string) {
  const manifestBytes = await readFile(join(directory, "corpus.json"));
  assert.ok(manifestBytes.length <= 65_536);
  const manifest: unknown = JSON.parse(manifestBytes.toString("utf8"));
  assert.ok(object(manifest) && manifest.schemaVersion === 1 && manifest.profile === "extism-u32-sum-v1"
    && manifest.compiler === "wat@1.264.0" && Array.isArray(manifest.fixtures));
  const corpus = [];
  for (const value of manifest.fixtures) {
    const item: unknown = value;
    assert.ok(object(item) && typeof item.name === "string" && names.includes(item.name));
    assert.equal(item.file, item.name + ".wasm");
    assert.ok(typeof item.moduleDigest === "string" && /^sha256:[a-f0-9]{64}$/u.test(item.moduleDigest));
    const path = join(directory, item.name + ".wasm");
    const metadata = await lstat(path);
    assert.ok(metadata.isFile() && !metadata.isSymbolicLink() && metadata.size <= 65_536);
    const bytes = await readFile(path);
    assert.equal(bytes.byteLength, item.byteLength);
    assert.equal(sha256(bytes), item.moduleDigest);
    corpus.push({ name: item.name, bytes, digest: sha256(bytes) });
  }
  assert.deepEqual(corpus.map(value => value.name).sort(), [...names].sort());
  return { corpus, manifestDigest: sha256(manifestBytes) };
}

test("an installed verified Wasm artifact reaches the finite native executor with useful output and observed exit", { timeout: 300_000 }, async context => {
  assert.equal(platform, "linux", "This mandatory profile cannot silently skip");
  assert.equal(arch, "x64");
  const toolsDirectory = env.EF_ARTIFACT_TOOLS_DIR;
  const output = env.EF_QUALIFICATION_ARTIFACT_DIR;
  const executable = env.EF_WASM_EXECUTOR;
  const corpusDirectory = env.EF_WASM_CORPUS_DIR;
  assert.ok(toolsDirectory && output && executable && corpusDirectory);
  assert.ok([toolsDirectory, output, executable, corpusDirectory].every(isAbsolute));
  const executableMetadata = await lstat(executable);
  assert.ok(executableMetadata.isFile() && !executableMetadata.isSymbolicLink());
  const executableDigest = sha256(await readFile(executable));
  const archive = env.EF_QUALIFICATION_INPUT_ARCHIVE ?? join(output, qualifiedArchiveName("packages/node-artifact"));
  assert.ok(isAbsolute(archive));
  const archiveDigest = sha256(await readFile(archive));
  const { corpus, manifestDigest } = await readCorpus(corpusDirectory);
  const sum = corpus.find(value => value.name === "sum");
  assert.ok(sum);
  const tools = await selectedTools(toolsDirectory);
  const temporary = await mkdtemp(join(dirname(repository), "ef-wasm-installed-"));
  let closeRegistry: (() => Promise<void>) | undefined;
  context.after(async () => {
    try { await closeRegistry?.(); }
    finally { await rm(temporary, { recursive: true, force: true }); }
  });
  const publisherDirectory = join(temporary, "publisher");
  await mkdir(publisherDirectory);
  const registry = await createRegistryFixture(publisherDirectory, tools);
  closeRegistry = registry.close;
  const candidates: WasmCaptureInputs["candidates"][number][] = [];
  for (const item of corpus) candidates.push({ name: item.name,
    request: await registry.publishWasm("wasm-" + item.name, item.bytes), moduleDigest: item.digest, byteLength: item.bytes.length });
  const good = candidates.find(value => value.name === "sum");
  assert.ok(good);
  const refusals: WasmCaptureInputs["refusals"][number][] = [];
  for (const [name, field, value] of [
    ["wrong-target", "target", "wasm32/other"], ["wrong-scope", "scope", "example/other"],
    ["wrong-publisher", "publisher", "publisher/other"],
  ] as const) refusals.push({ name, request: await registry.publishWasm("wasm-" + name, sum.bytes,
    Object.fromEntries([["dev.extension-foundation." + field, value]])), code: "artifact.identity", verifier: "wasm" });
  for (const [name, expected] of [
    ["wrong-contract", { ...good.request.expected, contract: "compute/other" }],
    ["wrong-revision", { ...good.request.expected, revision: 2 }],
    ["wrong-loader", { ...good.request.expected, loader: "other-loader" }],
  ] as const) refusals.push({ name, request: { ...good.request, expected }, code: "artifact.identity", verifier: "wasm" });
  const oversize = new Uint8Array(65_537);
  oversize.set(sum.bytes);
  refusals.push({ name: "module-size", request: await registry.publishWasm("wasm-oversize", oversize), code: "artifact.manifest", verifier: "wasm" });
  refusals.push({ name: "wrong-media", request: await registry.publishWasm("wasm-media", sum.bytes, {},
    value => value.replace('"mediaType":"application/wasm"', '"mediaType":"application/octet-stream"')),
    code: "artifact.manifest", verifier: "wasm" });
  refusals.push({ name: "additional-layer", request: await registry.publishWasm("wasm-extra", sum.bytes, {}, value => {
    const manifest: unknown = JSON.parse(value);
    assert.ok(object(manifest) && Array.isArray(manifest.layers));
    const entry: unknown = manifest.layers.at(0);
    assert.ok(object(entry));
    return JSON.stringify({ ...manifest, layers: [...manifest.layers, { ...entry, mediaType: "application/octet-stream",
      annotations: { "org.opencontainers.image.title": "data.bin" } }] });
  }), code: "artifact.manifest", verifier: "wasm" });
  refusals.push({ name: "wrong-key-pin", request: { ...good.request,
    trustedPublisher: { ...good.request.trustedPublisher, keyDigest: "sha256:" + "0".repeat(64) as `sha256:${string}` } },
    code: "artifact.signature", verifier: "wasm" });
  refusals.push({ name: "invalid-signature", request: { ...good.request, signatureBytes: [123, 125] }, code: "artifact.signature", verifier: "wasm" });
  const esm = await registry.publish("esm-not-wasm", "export const inert = true;");
  refusals.push({ name: "esm-as-wasm", request: { ...esm, expected: { ...esm.expected, target: "wasm32/extism-v1" } },
    code: "artifact.manifest", verifier: "wasm" });
  refusals.push({ name: "wasm-as-esm", request: { ...good.request, expected: { ...good.request.expected, target: "node/linux/x64" } },
    code: "artifact.manifest", verifier: "esm" });

  const assetFiles = [{ path: "data/release.json", content: '{"schemaVersion":1,"release":"TEST/signed-assets"}' },
    { path: "data/contributions.json", content: '{"schemaVersion":2,"contributions":[]}' }];
  const release = assetFiles[0]; const contributions = assetFiles[1]; assert.ok(release && contributions);
  const assetRequest = await registry.publishWasm("wasm-signed-assets", sum.bytes, {}, undefined,
    { releaseManifest: release.content, contributions: contributions.content, binding: good.request.expected });
  const signedAssets: WasmCaptureInputs["signedAssets"] = { request: assetRequest, moduleDigest: sum.digest, byteLength: sum.bytes.length,
    files: assetFiles.map(file => ({ ...file, digest: sha256(file.content) })) };
  refusals.push({ name: "signed-assets-require-opt-in", request: assetRequest, code: "artifact.manifest", verifier: "wasm" });

  const consumer = join(temporary, "consumer");
  const stagingRoot = join(temporary, "staging");
  await mkdir(consumer);
  await mkdir(stagingRoot);
  const types: unknown = JSON.parse(await readFile(join(repository, "node_modules/@types/node/package.json"), "utf8"));
  assert.ok(object(types) && typeof types.version === "string");
  await installConsumer(repository, consumer, archive, types.version, join(temporary, "cold-metadata"), pnpm);
  await copyFile(join(repository, "tests/fixtures/packaged-artifact/wasm-consumer.ts"), join(consumer, "wasm-consumer.ts"));
  const input: WasmCaptureInputs = { tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, candidates, refusals, signedAssets };
  await writeFile(join(consumer, "input.json"), JSON.stringify(input));
  await writeFile(join(consumer, "tsconfig.json"), JSON.stringify({ compilerOptions: {
    target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
    skipLibCheck: false, noEmitOnError: true, declaration: true, outDir: "output",
  }, files: ["wasm-consumer.ts"] }, null, 2));
  const compiler = await runFile(execPath, [join(repository, "node_modules/typescript/bin/tsc"), "--project", "tsconfig.json",
    "--listFiles", "--pretty", "false"], { cwd: consumer, timeout: 60_000 });
  const compilerFiles = compiler.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerFiles.some(path => path.includes("node_modules") && path.includes("node-artifact") && path.endsWith("index.d.ts")));
  assert.ok(compilerFiles.every(path => !path.startsWith(join(repository, "packages") + sep)));
  const execution = await runFile(execPath, ["--input-type=module", "-e",
    'import { readFile } from "node:fs/promises"; import { captureWasm } from "./output/wasm-consumer.js"; ' +
    'console.log(JSON.stringify(await captureWasm(JSON.parse(await readFile("input.json", "utf8")))));'],
  { cwd: consumer, timeout: 180_000, maxBuffer: 1024 * 1024 });
  const observed: Awaited<ReturnType<typeof captureWasm>> = JSON.parse(execution.stdout);
  assert.equal(observed.profile, "installed-wasm-capture");
  assert.deepEqual(observed.refusals, refusals.map(value => ({ name: value.name, code: value.code })));
  assert.equal(observed.detachedCopies, names.length);
  assert.equal(observed.stagingEmpty, true);
  assert.deepEqual(observed.assetCapture, { artifactDigest: assetRequest.digest, captureProfile: "wasm-module-assets-v1",
    moduleDigest: sum.digest, files: [{ path: "entry.wasm", kind: "module", digest: sum.digest, size: sum.bytes.length },
      ...signedAssets.files.map(file => ({ path: file.path, kind: "asset", digest: file.digest, size: Buffer.byteLength(file.content) }))],
    detachedAssets: 2, stagingEmpty: true });
  assert.ok((await realpath(fileURLToPath(observed.publicEntry))).startsWith(join(consumer, "node_modules") + sep));
  assert.deepEqual(observed.captures.map(value => value.name).sort(), [...names].sort());
  for (const item of observed.captures) {
    const original = candidates.find(value => value.name === item.name);
    assert.ok(original);
    assert.equal(item.facts.digest, original.request.digest);
    assert.equal(item.moduleDigest, original.moduleDigest);
    assert.equal(sha256(Buffer.from(item.bytes, "base64")), original.moduleDigest);
    assert.equal(Buffer.from(item.bytes, "base64").length, original.byteLength);
  }
  assert.deepEqual(await readdir(stagingRoot), []);
  // Transport is physically gone before native execution; only the installed
  // verifier's detached captured bytes travel across this trusted TEST boundary.
  await registry.close();
  closeRegistry = undefined;
  const native = await qualifyNativeWasm(executable, observed.captures, join(temporary, "native"));
  const evidence = { schemaVersion: 1, profile: "installed-signed-wasm-native", archiveDigest,
    nativeExecutableDigest: executableDigest, corpusManifestDigest: manifestDigest,
    consumerLockDigest: sha256(await readFile(join(consumer, "pnpm-lock.yaml"))),
    signedModules: observed.captures.map(value => ({ name: value.name, artifactDigest: value.facts.digest, moduleDigest: value.moduleDigest })),
    captureRefusals: observed.refusals, signedAssetCapture: observed.assetCapture, detachedCopies: observed.detachedCopies, native,
    registryTerminatedBeforeNative: true };
  await writeFile(join(output, "wasm-native-journey.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({ profile: evidence.profile, archiveDigest, nativeExecutableDigest: executableDigest,
    signedModules: evidence.signedModules.length, captureRefusals: evidence.captureRefusals.length, nativeCommands: native.nativeCommands }));
});
