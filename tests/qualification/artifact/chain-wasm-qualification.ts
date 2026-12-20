import assert from "node:assert/strict";
import { mkdir, open, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { execPath } from "node:process";
import { runFile, sha256 } from "./native-tools.ts";

import { compileTitleRule, type TitleTestRuntime } from "../../fixtures/packaged-artifact/title-test-runtime-adapter.ts";
import { reviewTitleWat, headingTitleWat, thirdTitleWat } from "../../fixtures/packaged-artifact/title-rule-wasm-source.ts";
import { titleRuntimeProfile } from "../../../fixtures/extism-title-profile/profile.ts";
import type { IsolatedTitleInputs } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";
export type WasmTitleQualificationInput = IsolatedTitleInputs;

/** One existing isolated Title project-kit installation; all execution imports resolve inside this cold Host. */
export async function qualifyWasmTitleChain(repository: string, host: string, input: WasmTitleQualificationInput, reviewedAdapter: { readonly path: string; readonly digest: `sha256:${string}` }, runtime: QualifiedTitleRuntime) {
  assert.equal(input.imageId, runtime.imageId);
  assert.equal(input.dockerPath, runtime.dockerPath);
  assert.equal(input.dockerUseSudo, runtime.dockerUseSudo);
  assert.equal(reviewedAdapter.digest, runtime.adapterDigest);
  assert.ok(isDigest(input.imageId));
  assert.ok(isAbsolute(input.dockerPath));
  await mkdir(join(input.cleanupJournalRoot, "pending"), { recursive: true });
  await mkdir(join(input.cleanupJournalRoot, "settled"), { recursive: true });
  assert.deepEqual(await readdir(join(input.cleanupJournalRoot, "pending")), [], "Unresolved native obligations require explicit recovery before fresh work");
  const adapter = await readFile(reviewedAdapter.path);
  assert.equal(sha256(adapter), reviewedAdapter.digest);
  await writeFile(join(host, "qualification/run-title-adapter.ts"), adapter, { flag: "wx" });
  const source = await readFile(join(repository, "fixtures/composed-review-consumer/qualification/title-chain-consumer.ts"), "utf8");
  await writeFile(join(host, "qualification/title-chain-consumer.ts"), source.replaceAll('"../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js"', '"./run-title-adapter.js"').replaceAll('"../../../tests/fixtures/packaged-artifact/title-chain-inputs.js"', '"./title-chain-inputs.js"').replaceAll('"../', '"../src/'), { flag: "wx" });
  await writeFile(join(host, "qualification/title-chain-inputs.ts"),
    await readFile(join(repository, "tests/fixtures/packaged-artifact/title-chain-inputs.ts")), { flag: "wx" });
  const inputsPath = join(host, "title-chain-inputs.json");
  await writeFile(inputsPath, JSON.stringify(input), { flag: "wx" });
  await writeFile(join(host, "qualification/title-chain-entry.ts"),
    'import { readFile } from "node:fs/promises";\n' +
    'import { observeIsolatedTitleChain, type IsolatedTitleInputs } from "./title-chain-consumer.js";\n' +
    'const inputs = JSON.parse(await readFile("title-chain-inputs.json", "utf8")) as IsolatedTitleInputs;\n' +
    'console.log(JSON.stringify({ pid: process.pid, observed: await observeIsolatedTitleChain(inputs) }));\n', { flag: "wx" });
  await writeFile(join(host, "qualification/title-chain.tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false, noEmitOnError: true,
      rootDir: "..", outDir: "../title-chain-output", declaration: true },
    files: ["title-chain-entry.ts", "title-chain-consumer.ts", "run-title-adapter.ts"],
  }, null, 2), { flag: "wx" });
  const compiler = join(host, "node_modules/typescript/bin/tsc");
  const checked = await runFile(execPath, [compiler, "--project", "qualification/title-chain.tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerInputs.every(path => path.startsWith(host + "/")), "No producer source may satisfy this installed Host");
  const executed = await runFile(execPath, ["title-chain-output/qualification/title-chain-entry.js"],
    { cwd: host, timeout: 600_000, maxBuffer: 1024 * 1024 }).catch(async cause => {
      await retainTitleChildFailure(host, cause, compilerInputs, input, runtime, reviewedAdapter.digest);
      throw cause;
    });
  assert.equal(executed.stderr, "");
  const evidence: unknown = JSON.parse(executed.stdout);
  assert.ok(evidence !== null && typeof evidence === "object" && "pid" in evidence && "observed" in evidence);
  return { ...evidence, compilerInputs, runtimeReceiptDigest: runtime.receiptDigest, nativeSourceDigest: runtime.sourceDigest, adapterDigest: reviewedAdapter.digest,
    initialDigests: input.initial.map(value => value.digest), replacementDigests: input.replacement.map(value => value.digest),
    reportDigest: sha256(await readFile(input.reportPath)) };
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isDigest = (value: unknown): value is `sha256:${string}` => typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value);
interface ModuleReceipt { readonly digest: `sha256:${string}`; readonly bytes: number; readonly compileUs: number }
export interface QualifiedTitleRuntime {
  readonly imageId: `sha256:${string}`; readonly dockerPath: string; readonly dockerUseSudo: boolean;
  readonly sourceDigest: `sha256:${string}`; readonly adapterDigest: `sha256:${string}`; readonly receiptDigest: `sha256:${string}`;
  readonly modules: Readonly<Record<string, ModuleReceipt>>;
}

/** Fresh maintained RUN proof must describe this exact source/adapter/guest cohort. */
export async function readQualifiedTitleRuntime(repository: string, path: string): Promise<QualifiedTitleRuntime> {
  assert.ok(isAbsolute(path));
  const bytes = await readFile(path);
  assert.ok(bytes.byteLength < 256 * 1024);
  const value: unknown = JSON.parse(bytes.toString("utf8"));
  assert.ok(record(value) && value.schemaVersion === 1 && value.status === "passed" && value.profile === titleRuntimeProfile.id && value.target === titleRuntimeProfile.target);
  assert.ok(isDigest(value.imageId) && isDigest(value.sourceDigest) && isDigest(value.adapterDigest));
  assert.ok(typeof value.dockerPath === "string" && isAbsolute(value.dockerPath) && typeof value.dockerUseSudo === "boolean");
  assert.equal(value.physicalCancellationExit, 137);
  assert.equal(value.recoveryExit, 137);
  assert.equal(value.recoveryBusinessRetry, false);
  assert.equal(value.allOwnedResourcesClosed, true);
  assert.equal(value.compilerCanaryRequests, 0);
  assert.ok(record(value.liveResourceAtCleanupFault) && value.liveResourceAtCleanupFault.Running === true);
  const bindings = await Promise.all(titleRuntimeProfile.nativeSources.map(async source => ({ path: source, digest: sha256(await readFile(join(repository, source))) })));
  assert.deepEqual(value.bindings, bindings);
  assert.equal(value.sourceDigest, sha256(JSON.stringify(bindings)));
  assert.equal(value.adapterDigest, sha256(await readFile(join(repository, "tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts"))));
  const starter = await readFile(join(repository, "tests/fixtures/packaged-artifact/title-author-starter.wat"), "utf8");
  const guestSources = { review: sha256(reviewTitleWat), heading: sha256(headingTitleWat), third: sha256(thirdTitleWat), starter: sha256(starter) };
  assert.deepEqual(value.guestSources, guestSources);
  assert.ok(record(value.modules));
  assert.deepEqual(Object.keys(value.modules).sort(), Object.keys(guestSources).sort());
  const modules: Record<string, ModuleReceipt> = {};
  for (const role of Object.keys(guestSources)) {
    const module = value.modules[role];
    assert.ok(record(module) && isDigest(module.digest) && typeof module.bytes === "number" && Number.isSafeInteger(module.bytes) && module.bytes > 0 && module.bytes <= 65536 &&
      typeof module.compileUs === "number" && Number.isSafeInteger(module.compileUs) && module.compileUs >= 0);
    modules[role] = { digest: module.digest, bytes: module.bytes, compileUs: module.compileUs };
  }
  return Object.freeze({ imageId: value.imageId, dockerPath: value.dockerPath, dockerUseSudo: value.dockerUseSudo,
    sourceDigest: value.sourceDigest, adapterDigest: value.adapterDigest, receiptDigest: sha256(bytes), modules: Object.freeze(modules) });
}

/** Compiler uses the existing reviewed adapter; command and storage authority stay in this TEST owner. */
export async function createQualifiedTitleCompiler(root: string, receipt: QualifiedTitleRuntime) {
  const scratchRoot = join(root, "scratch");
  const journal = join(root, "journal");
  await mkdir(scratchRoot, { recursive: true });
  for (const kind of ["pending", "settled"]) await mkdir(join(journal, kind), { recursive: true });
  assert.deepEqual(await readdir(join(journal, "pending")), []);
  const syncDirectory = async (directory: string) => { const handle = await open(directory, "r"); try { await handle.sync(); } finally { await handle.close(); } };
  const context: TitleTestRuntime = { imageId: receipt.imageId, dockerPath: receipt.dockerPath, scratchRoot,
    runFile: async (command, args, options) => {
      assert.equal(command, receipt.dockerPath);
      return runFile(receipt.dockerUseSudo ? "/usr/bin/sudo" : receipt.dockerPath,
        receipt.dockerUseSudo ? ["-n", receipt.dockerPath, ...args] : args, options);
    },
    recordCleanupObligation: async obligation => {
      await writeFile(join(journal, "pending", obligation.operationId + ".json"), JSON.stringify(obligation), { flag: "wx", mode: 0o600, flush: true });
      await syncDirectory(join(journal, "pending"));
    },
    settleCleanupObligation: async obligation => {
      const path = join(journal, "pending", obligation.operationId + ".json");
      assert.deepEqual(JSON.parse(await readFile(path, "utf8")), obligation);
      await rename(path, join(journal, "settled", obligation.operationId + ".json"));
      await syncDirectory(join(journal, "settled")); await syncDirectory(join(journal, "pending"));
    },
  };
  const inspected = await context.runFile(receipt.dockerPath, ["image", "inspect", receipt.imageId], { cwd: root, timeout: 15000, maxBuffer: 131072 });
  const image: unknown = JSON.parse(inspected.stdout);
  assert.ok(Array.isArray(image) && image.length === 1 && record(image[0]) && image[0].Os === "linux" && image[0].Architecture === "amd64" && record(image[0].Config));
  assert.ok(record(image[0].Config.Labels) && image[0].Config.Labels[titleRuntimeProfile.imageSourceLabel] === receipt.sourceDigest);
  const roleSources = { review: reviewTitleWat, heading: headingTitleWat, third: thirdTitleWat };
  return Object.freeze({
    compile: async (source: string) => {
      const compiled = await compileTitleRule(context, source);
      const role = Object.entries(roleSources).find(([, known]) => known === source)?.[0];
      if (role !== undefined) { assert.equal(compiled.digest, receipt.modules[role]?.digest); assert.equal(compiled.bytes.byteLength, receipt.modules[role]?.bytes); }
      assert.deepEqual(await readdir(join(journal, "pending")), []);
      return compiled;
    },
    assertClosed: async () => { assert.deepEqual(await readdir(join(journal, "pending")), []); assert.deepEqual(await readdir(scratchRoot), []); },
  });
}

/** Private TEST diagnostics only; never returned to the public author surface. */
async function retainTitleChildFailure(host: string, cause: unknown, compilerInputs: readonly string[],
  input: WasmTitleQualificationInput, runtime: QualifiedTitleRuntime, adapterDigest: `sha256:${string}`) {
  const own = (key: string): unknown => cause !== null && typeof cause === "object"
    ? Object.getOwnPropertyDescriptor(cause, key)?.value : undefined;
  const bounded = (value: unknown) => {
    const bytes = typeof value === "string" ? Buffer.from(value, "utf8") : Buffer.alloc(0);
    return { text: bytes.subarray(Math.max(0, bytes.length - 32768)).toString("utf8"), truncated: bytes.length > 32768 };
  };
  const sources = compilerInputs.filter(path => path.startsWith(host + "/") && !path.includes("/node_modules/")).sort();
  const sourceHashes = await Promise.all(sources.slice(0, 64).map(async path => {
    const relative = path.slice(host.length + 1);
    try {
      const info = await stat(path);
      if (!info.isFile() || info.size > 131072) return { path: relative, status: "source-budget" };
      return { path: relative, digest: sha256(await readFile(path)) };
    } catch { return { path: relative, status: "source-unavailable" }; }
  }));
  const code = own("code");
  const diagnostic = { schemaVersion: 1, status: "failed", phase: "installed-title-execution",
    code: typeof code === "number" && Number.isInteger(code) ? code : typeof code === "string" ? code.slice(0, 64) : "unknown",
    signal: typeof own("signal") === "string" ? String(own("signal")).slice(0, 32) : null,
    stdout: bounded(own("stdout")), stderr: bounded(own("stderr")), sourceHashes, sourceHashesTruncated: sources.length > 64,
    runtimeReceiptDigest: runtime.receiptDigest, nativeSourceDigest: runtime.sourceDigest, adapterDigest,
    initialDigests: input.initial.map(value => value.digest), replacementDigests: input.replacement.map(value => value.digest) };
  try {
    await writeFile(join(host, "title-chain-child-failure.json"), JSON.stringify(diagnostic, null, 2), { flag: "wx", mode: 0o600, flush: true });
  } catch (persistenceCause) {
    throw new AggregateError([cause, persistenceCause], "Installed Title child failed; private diagnostic persistence also failed", { cause });
  }
}
