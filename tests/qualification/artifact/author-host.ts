import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, sep } from "node:path";
import { env, execPath } from "node:process";
import { Ajv2020 } from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import { parse } from "yaml";
import { installConsumer } from "./install-consumer.ts";
import { runFile, runNativeFile, sha256 } from "./native-tools.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";

type Registry = Awaited<ReturnType<typeof createRegistryFixture>>;
type Pnpm = (args: readonly string[], cwd: string) => Promise<void>;
const contractName = "@ef-qualification/document-review-contract";
const authorName = "@ef-qualification/document-review-author";
const adapterName = "@ef-qualification/candidate-admission";

async function writeProject(directory: string, name: string, dependencies: Record<string, string> = {},
  peerDependencies: Record<string, string> = {}) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "package.json"), JSON.stringify({
    name, version: "0.0.0", private: true, type: "module", files: ["output"],
    exports: { ".": { types: "./output/index.d.ts", import: "./output/index.js" },
      ...(name === contractName ? { "./candidate-envelope.schema.json": "./output/candidate-envelope.schema.json" } : {}),
      ...(name === adapterName ? { "./schema": { types: "./output/schema.d.ts", import: "./output/schema.js" } } : {}) },
    dependencies, peerDependencies,
  }, null, 2));
}

async function compile(compiler: string, directory: string, files: readonly string[], nodeTypes: boolean, noEmit = false) {
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"],
      types: nodeTypes ? ["node"] : [], strict: true, noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true, skipLibCheck: false, noEmitOnError: true,
      declaration: true, outDir: "output", noEmit,
    }, files,
  }, null, 2));
  const result = await runFile(execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  return result.stdout.trim().split(/\r?\n/u);
}

async function pack(pnpm: Pnpm, directory: string, destination: string) {
  await mkdir(destination);
  await pnpm(["pack", "--pack-destination", destination], directory);
  const names = (await readdir(destination)).filter(name => name.endsWith(".tgz"));
  assert.equal(names.length, 1);
  return join(destination, names[0]!);
}

async function installContractOnly(pnpm: Pnpm, directory: string) {
  await pnpm(["install", "--lockfile-only", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  await pnpm(["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  const lock = await readFile(join(directory, "pnpm-lock.yaml"), "utf8");
  assert.ok(lock.includes(contractName));
  for (const forbidden of ["@extension-foundation/", authorName + "@", adapterName, "ajv@", "@agent-teams/"]) {
    assert.ok(!lock.includes(forbidden), `Contract-only author must not acquire ${forbidden}`);
  }
}

async function writeStandaloneSchema(repository: string, directory: string, schema: Buffer) {
  const engine: unknown = JSON.parse(await readFile(new URL(import.meta.resolve("ajv/package.json")), "utf8"));
  assert.ok(engine !== null && typeof engine === "object" && "version" in engine && engine.version === "8.20.0");
  const value: unknown = JSON.parse(schema.toString("utf8"));
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  const ajv = new Ajv2020({ strict: true, allErrors: true, code: { source: true } });
  const generated = standalone.default(ajv, ajv.compile(value));
  assert.deepEqual([...generated.matchAll(/require\("([^"]+)"\)/gu)].map(match => match[1]), ["ajv/dist/runtime/ucs2length"]);
  const localized = generated.replace('require("ajv/dist/runtime/ucs2length")', 'require("./schema-runtime.cjs")');
  const helper = await readFile(new URL(import.meta.resolve("ajv/dist/runtime/ucs2length.js")));
  const license = await readFile(new URL(import.meta.resolve("ajv/LICENSE")));
  await writeFile(join(directory, "output", "schema.cjs"), localized);
  await writeFile(join(directory, "output", "schema-runtime.cjs"), helper);
  await writeFile(join(directory, "output", "AJV-LICENSE"), license);
  await writeFile(join(directory, "output", "schema.js"),
    'import validate from "./schema.cjs";\nexport const validateCandidateEnvelope = validate;\n');
  await writeFile(join(directory, "output", "schema.d.ts"), `import type { CandidateEnvelope } from "${contractName}";\n` +
    'export declare const validateCandidateEnvelope: ((value: unknown) => value is CandidateEnvelope) & {\n' +
    '  readonly errors: readonly { readonly keyword: string }[] | null;\n};\n');
  const lock = parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")) as {
    packages: Record<string, { resolution: { integrity: string } }>;
  };
  const integrity = lock.packages["ajv@8.20.0"]?.resolution.integrity;
  assert.equal(typeof integrity, "string");
  return { engine: "ajv@8.20.0", integrity, schema: sha256(schema), generated: sha256(Buffer.from(generated)),
    localized: sha256(Buffer.from(localized)), helper: sha256(helper), license: sha256(license) };
}

export async function qualifyIndependentAuthor(
  repository: string, temporary: string, registry: Registry, pnpm: Pnpm,
  artifactArchive: string, typesVersion: string, tools: { readonly oras: { readonly path: string; readonly digest: string }; readonly cosign: { readonly path: string; readonly digest: string } },
  retainedCore: string | undefined,
) {
  const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
  const selectArchive = async (built: string) => {
    if (retainedCore === undefined) return built;
    const retained = join(dirname(retainedCore), basename(built));
    assert.deepEqual(await readFile(built), await readFile(retained), "The fresh author fixture must match the retained producer bytes");
    return retained;
  };
  const fixtures = join(repository, "tests", "fixtures", "packaged-artifact");
  const contract = join(temporary, "review-contract");
  await writeProject(contract, contractName);
  await copyFile(join(fixtures, "review-contract.ts"), join(contract, "index.ts"));
  await copyFile(join(repository, "tests", "qualification", "candidate-envelope-v2-contract.ts"),
    join(contract, "candidate-envelope-v2-contract.ts"));
  await compile(compiler, contract, ["index.ts", "candidate-envelope-v2-contract.ts"], false);
  const schema = await readFile(join(repository, "docs", "qualification", "candidate-extension-contribution-v2.schema.json"));
  await writeFile(join(contract, "output", "candidate-envelope.schema.json"), schema);
  const contractArchive = await selectArchive(await pack(pnpm, contract, join(temporary, "contract-archives")));
  const contractEntries = (await runFile("tar", ["-tzf", contractArchive], { timeout: 30_000 })).stdout;
  assert.ok(contractEntries.includes("package/output/index.d.ts"));
  assert.ok(!contractEntries.includes("review-author") && !contractEntries.includes("review-host"));

  const author = join(temporary, "review-author");
  await writeProject(author, authorName, { [contractName]: `file:${contractArchive}` });
  await copyFile(join(fixtures, "review-author.ts"), join(author, "index.ts"));
  const contractAdapter = `export * from "${contractName}";\n`;
  await writeFile(join(author, "review-contract.ts"), contractAdapter);
  await copyFile(join(fixtures, "review-declarations.ts"), join(author, "review-declarations.ts"));
  await installContractOnly(pnpm, author);
  const authorFiles = await compile(compiler, author, ["index.ts", "review-contract.ts", "review-declarations.ts"], false);
  assert.ok(authorFiles.some(file => file.includes("document-review-contract") && file.endsWith("index.d.ts")));
  assert.ok(authorFiles.every(file => !file.includes(`${sep}packages${sep}core${sep}src${sep}`) &&
    !file.includes(`${sep}packages${sep}node-artifact${sep}src${sep}`)));
  await copyFile(join(fixtures, "review-contract-types.ts"), join(author, "review-contract-types.ts"));
  await compile(compiler, author, ["review-contract-types.ts"], false, true);
  const declarations = await runFile(execPath, ["--input-type=module", "-e",
    'import { contributions } from "./output/review-declarations.js"; console.log(JSON.stringify(contributions));'],
  { cwd: author, timeout: 30_000 });
  await writeFile(join(author, "output", "contributions.json"), declarations.stdout.trim());
  // The emitted implementation has type-only contract imports. Publish a portable
  // exact peer requirement, never the producer's temporary file: dependency.
  await writeProject(author, authorName, {}, { [contractName]: "0.0.0" });
  const authorArchive = await selectArchive(await pack(pnpm, author, join(temporary, "author-archives")));
  // Publish the actual emitted entry extracted from the independently packed archive.
  const source = (await runNativeFile("tar", ["-xOzf", authorArchive, "package/output/index.js"],
    { encoding: "buffer", timeout: 30_000 })).stdout;
  const sourceText = source.toString("utf8");
  assert.deepEqual(Buffer.from(sourceText), source);
  assert.ok(!sourceText.includes(contractName), "The executable must not import its compile-time contract");
  const declarationBytes = (await runNativeFile("tar", ["-xOzf", authorArchive, "package/output/contributions.json"],
    { encoding: "buffer", timeout: 30_000 })).stdout;
  assert.deepEqual(declarationBytes, Buffer.from(declarations.stdout.trim()));
  const contributions: unknown = JSON.parse(declarationBytes.toString("utf8"));
  assert.ok(Array.isArray(contributions) && contributions.length === 2);
  const [rule, quota] = contributions as [Record<string, unknown>, Record<string, unknown>];
  await rm(contract, { recursive: true });
  await rm(author, { recursive: true });

  const baseSource = "export function review() { return null; }\nexport function publishFinding() { return false; }\n";
  const unrelatedSource = "globalThis.efReviewWitness.evaluations++;\nexport function review() { return \"unrelated control\"; }\n" +
    "export function admitQueue() { return { allowed: false, free: 0 }; }\nexport function publishFinding() { return false; }\n";
  const annotations = { "dev.extension-foundation.contract": "document/review-rule",
    "dev.extension-foundation.revision": "1", "dev.extension-foundation.loader": "document-review-v1" };
  async function publishMetadata(name: string, metadata: string, body = sourceText) {
    const artifact = await registry.publish(name, body, annotations, undefined, metadata);
    return { ...artifact, expected: { ...artifact.expected, contract: "document/review-rule", revision: 1, loader: "document-review-v1" } };
  }
  function publish(name: string, id: string, requiredDigest: string | null, contributions: unknown, body = sourceText) {
    return publishMetadata(name, JSON.stringify({ pluginId: `publisher/fixture/${id}`, requiredDigest, contributions }), body);
  }
  const base = await publish("review-base", "a", null, [], baseSource);
  const alternateBase = await publish("review-alternate", "a", null, [], baseSource + "\n// distinct selected revision\n");
  assert.notEqual(base.digest, alternateBase.digest);
  const baseWithRule = await publish("review-base-with-rule", "a", null, contributions, baseSource);
  const extension = await publish("review-extension", "b", base.digest, contributions);
  const incompatibleContract = await publish("review-incompatible", "b", base.digest,
    [{ ...rule, contract: { id: "document/review-rule", revision: 2 } }, quota]);
  // Genuine signed controls: JSON.parse alone would silently select the last
  // duplicate field, and the generic matcher correctly permits distinct IDs.
  const ambiguousMetadata = await publishMetadata("review-ambiguous",
    `{"pluginId":"publisher/fixture/b","requiredDigest":${JSON.stringify(base.digest)},"contributions":[],"contributions":${JSON.stringify(contributions)}}`);
  const multipleRules = await publish("review-multiple", "b", base.digest, [
    ...contributions, { ...rule, id: "document/second-rule", payload: { limit: 5 } },
  ]);
  const optionalRule = await publish("review-optional-rule", "b", base.digest, [{ ...rule, required: false }, quota]);
  const invalidSettings = await publish("review-invalid", "b", base.digest, [{ ...rule, payload: { limit: 0 } }, quota]);
  const operationContractMismatch = await publish("review-operation-contract", "b", base.digest,
    [quota, { ...rule, operation: "observe", required: false }]);
  const unknown = { ...rule, id: "optional/presentation", extensionPoint: { id: "presentation/future", revision: 1 }, required: false };
  const semanticRefusals = [];
  for (const [name, value, reason] of [
    ["review-payload-swapped", [{ ...rule, payload: quota.payload }, quota], "invalid-contribution-payload"],
    ["optional-quota-payload-swapped", [rule, { ...quota, payload: rule.payload, required: false }], "invalid-contribution-payload"],
    ["point-swapped", [rule, { ...quota, extensionPoint: rule.extensionPoint }], "unknown-required-contract"],
    ["unsupported-operation", [rule, { ...quota, operation: "replace", required: false }], "unsupported-point-operation"],
    ["unsupported-execution-profile", [{ ...rule, operation: "observe",
      contract: { id: "document/review-observer", revision: 1 } }, quota], "unsupported-review-rule-profile"],
    ["unknown-required-point", [...contributions, { ...unknown, required: true }], "unknown-required-point"],
    ["optional-arbitrary-entry", [...contributions, { ...unknown, entry: "unreviewed.js" }], "invalid-contribution-carrier"],
  ] as const) {
    semanticRefusals.push({ name, request: await publish(name, "b", base.digest, value), reason });
  }
  const unknownOptional = await publish("review-unknown-optional", "b", base.digest, [...contributions, unknown]);
  const reordered = await publish("review-reordered", "b", base.digest, [...contributions].reverse());
  const unrelated = await publish("review-unrelated", "d", null, [], unrelatedSource);
  const signedEntry = await registry.moduleBlob(extension);
  assert.deepEqual(await readFile(signedEntry), source, "Signed executable bytes must be the independently packed entry");

  let coreArchive = retainedCore;
  if (coreArchive === undefined) {
    const destination = join(temporary, "review-core-archives");
    await mkdir(destination);
    await pnpm(["--dir", "packages/core", "pack", "--pack-destination", destination], repository);
    coreArchive = join(destination, "extension-foundation-core-0.0.0.tgz");
  }
  const host = join(temporary, "review-host");
  const stagingRoot = join(temporary, "review-staging");
  await mkdir(host);
  await mkdir(stagingRoot);
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "review-metadata-cache"), pnpm,
    { [contractName]: contractArchive, "@extension-foundation/core": coreArchive });
  // Compile the TEST adapter against installed peer archives, then remove its
  // producer before the independent Host compiles and uses the packed adapter.
  const adapter = join(host, "adapter-producer");
  await writeProject(adapter, adapterName, {}, { [contractName]: "0.0.0", "@extension-foundation/core": "0.0.0" });
  await copyFile(join(repository, "tests", "qualification", "candidate-envelope-v2.ts"), join(adapter, "index.ts"));
  await writeFile(join(adapter, "candidate-envelope-v2-contract.ts"),
    `export type { CandidateEnvelope, CandidateOperation } from "${contractName}";\n`);
  await compile(compiler, adapter, ["index.ts", "candidate-envelope-v2-contract.ts"], true);
  const schemaProvenance = await writeStandaloneSchema(repository, adapter, schema);
  const adapterArchive = await selectArchive(await pack(pnpm, adapter, join(temporary, "adapter-archives")));
  await rm(adapter, { recursive: true });
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "review-adapter-metadata-cache"), pnpm,
    { [contractName]: contractArchive, "@extension-foundation/core": coreArchive, [adapterName]: adapterArchive });
  await copyFile(join(fixtures, "review-host.ts"), join(host, "review-host.ts"));
  await copyFile(join(fixtures, "consumer.ts"), join(host, "consumer.ts"));
  await copyFile(join(fixtures, "candidate-schema-consumer.ts"), join(host, "candidate-schema-consumer.ts"));
  await copyFile(join(repository, "docs", "qualification", "candidate-extension-contribution-v2.vectors.json"),
    join(host, "candidate-vectors.json"));
  await writeFile(join(host, "review-contract.ts"), contractAdapter);
  await writeFile(join(host, "candidate-admission.ts"), `export * from "${adapterName}";\n` +
    `export { validateCandidateEnvelope } from "${adapterName}/schema";\n`);
  await writeFile(join(host, "inputs.ts"), 'import type { ReviewInputs } from "./review-host.js";\nexport const inputs = ' +
    JSON.stringify({ tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, base, alternateBase, baseWithRule,
      extension, incompatibleContract, ambiguousMetadata, multipleRules, optionalRule, invalidSettings, operationContractMismatch,
      semanticRefusals, unknownOptional, reordered, unrelated }) + " satisfies ReviewInputs;\n");
  const hostFiles = await compile(compiler, host,
    ["review-host.ts", "consumer.ts", "review-contract.ts", "candidate-admission.ts", "candidate-schema-consumer.ts", "inputs.ts"], true);
  assert.ok(hostFiles.some(file => file.includes("document-review-contract") && file.endsWith("index.d.ts")));
  assert.ok(hostFiles.some(file => file.includes("candidate-admission") && file.endsWith("index.d.ts")));
  for (const name of ["core", "node-artifact"]) {
    assert.ok(hostFiles.some(file => file.includes(`@extension-foundation${sep}${name}`) && file.endsWith("index.d.ts")));
    assert.ok(hostFiles.every(file => !file.includes(`${sep}packages${sep}${name}${sep}src${sep}`)));
  }
  const schemaRun = await runFile(execPath, ["output/candidate-schema-consumer.js"], { cwd: host, timeout: 30_000 });
  const schemaResult: unknown = JSON.parse(schemaRun.stdout);
  assert.deepEqual(schemaResult, { vectors: 12, asciiBoundaries: 2, unicodeBoundaries: 2 });
  const observed = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeReview } from "./output/review-host.js"; import { inputs } from "./output/inputs.js"; console.log(JSON.stringify(await observeReview(inputs)));'],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.deepEqual(await readdir(stagingRoot), []);
  const result: unknown = JSON.parse(observed.stdout);
  assert.deepEqual(result, { finding: "Title length 9 exceeds 5", quota: { allowed: true, free: 5 }, omitted: [],
    optionalOmissions: [{ id: "optional/presentation", reason: "unknown-point" }], capabilityOmissions: ["document/format"],
    writes: ["Title length 9 exceeds 5"], preflightRefusals: 20, receiverRefusals: 3, unrelatedUnchanged: true, tuplePredicateCalls: 0,
    refusalEvaluations: 0, refusalEffects: 0, actualEvaluations: 6, actualEffects: 1,
    selected: { base: base.digest, extension: extension.digest } });
  const evidence = { contractArchive: sha256(await readFile(contractArchive)), adapterArchive: sha256(await readFile(adapterArchive)),
    authorArchive: sha256(await readFile(authorArchive)),
    coreArchive: sha256(await readFile(coreArchive)), artifactArchive: sha256(await readFile(artifactArchive)),
    executable: sha256(source), declarations: sha256(declarationBytes),
    consumerLock: sha256(await readFile(join(host, "pnpm-lock.yaml"))), schemaProvenance, schemaResult, result };
  if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined) {
    assert.ok(isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR));
    await mkdir(env.EF_QUALIFICATION_ARTIFACT_DIR, { recursive: true });
    for (const path of [contractArchive, adapterArchive, authorArchive]) {
      await copyFile(path, join(env.EF_QUALIFICATION_ARTIFACT_DIR, basename(path)), constants.COPYFILE_EXCL);
    }
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "candidate-author-journey.json"), JSON.stringify(evidence, null, 2), { flag: "wx" });
  }
  return evidence;
}
