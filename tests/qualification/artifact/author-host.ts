import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, sep } from "node:path";
import { env, execPath } from "node:process";
import { Ajv2020 } from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import { parse } from "yaml";
import { reviewArtifactBinding } from "../../fixtures/packaged-artifact/review-contributions.ts";
import { adapterName, alternateAuthorName, authorName, compile, contractName, installContractOnly, pack, writeProject, type Pnpm } from "./author-project.ts";
import { qualifyComposedReview } from "./composed-host.ts";
import { createAuthoringKit } from "./authoring-kit.ts";
import { createProjectKit } from "./project-kit.ts";
import { publishProjectReview, runProjectReview } from "./project-execution.ts";
import { qualifyDurableProject } from "./project-postgres.ts";
import { projectLmuArchive } from "../../fixtures/packaged-artifact/project-kit-profile.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, runNativeFile, sha256 } from "./native-tools.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";
import { qualifiedArchiveName, qualifiedPackageVersion } from "../../../architecture/checks/admission-evidence/qualification-profile.ts";

type Registry = Awaited<ReturnType<typeof createRegistryFixture>>;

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
  await writeFile(join(directory, "output", "schema.d.ts"), 'import type { PointContribution as CandidateEnvelope } from "@extension-foundation/core";\n' +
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
  const artifactTools = { oras: tools.oras, cosign: tools.cosign };
  const selectArchive = async (built: string) => {
    if (retainedCore === undefined) return built;
    const retained = join(dirname(retainedCore), basename(built));
    assert.deepEqual(await readFile(built), await readFile(retained), "The fresh author fixture must match the retained producer bytes");
    return retained;
  };
  const fixtures = join(repository, "tests", "fixtures", "packaged-artifact");
  let coreArchive = retainedCore;
  if (coreArchive === undefined) {
    const destination = join(temporary, "review-core-archives");
    await mkdir(destination);
    await pnpm(["--dir", "packages/core", "pack", "--pack-destination", destination], repository);
    coreArchive = join(destination, qualifiedArchiveName("packages/core"));
  }
  const contract = join(temporary, "review-contract");
  await writeProject(contract, contractName);
  await copyFile(join(fixtures, "review-contract.ts"), join(contract, "index.ts"));
  await compile(compiler, contract, ["index.ts"], false);
  const schema = await readFile(join(repository, "docs", "qualification", "candidate-extension-contribution-v2.schema.json"));
  const contractArchive = await selectArchive(await pack(pnpm, contract, join(temporary, "contract-archives")));
  const contractEntries = (await runFile("tar", ["-tzf", contractArchive], { timeout: 30_000 })).stdout;
  assert.ok(contractEntries.includes("package/output/index.d.ts"));
  assert.ok(!contractEntries.includes("review-author") && !contractEntries.includes("review-host"));

  const contractAdapter = `export * from "${contractName}";\n`;
  // The declaration profile consumes EF's carrier separately. Neither semantic
  // author project installs EF or the development metadata adapter.
  const declarationsProject = join(temporary, "review-declarations");
  await writeProject(declarationsProject, "@ef-qualification/review-declarations", {
    [contractName]: `file:${contractArchive}`, "@extension-foundation/core": `file:${coreArchive}`,
  });
  await writeFile(join(declarationsProject, "review-contract.ts"), contractAdapter);
  for (const file of ["review-declarations.ts", "review-contributions.ts", "review-contract-types.ts"]) {
    await copyFile(join(fixtures, file), join(declarationsProject, file));
  }
  await pnpm(["install", "--lockfile-only", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], declarationsProject);
  await pnpm(["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], declarationsProject);
  await compile(compiler, declarationsProject, ["review-declarations.ts", "review-contributions.ts", "review-contract.ts"], false);
  await compile(compiler, declarationsProject, ["review-contract-types.ts"], false, true);
  const declarations = await runFile(execPath, ["--input-type=module", "-e",
    'import { contributions } from "./output/review-declarations.js"; console.log(JSON.stringify(contributions));'],
  { cwd: declarationsProject, timeout: 30_000 });
  const declarationBytes = Buffer.from(declarations.stdout.trim());
  async function buildAuthor(fixture: string, name: string) {
    const author = join(temporary, fixture);
    await writeProject(author, name, { [contractName]: `file:${contractArchive}` });
    await copyFile(join(fixtures, fixture + ".ts"), join(author, "index.ts"));
    await writeFile(join(author, "review-contract.ts"), contractAdapter);
    await installContractOnly(pnpm, author);
    const authorFiles = await compile(compiler, author, ["index.ts", "review-contract.ts"], false);
    assert.ok(authorFiles.some(file => file.includes("document-review-contract") && file.endsWith("index.d.ts")));
    assert.ok(authorFiles.every(file => !file.includes(`${sep}packages${sep}core${sep}src${sep}`) &&
      !file.includes(`${sep}packages${sep}node-artifact${sep}src${sep}`)));
    await writeFile(join(author, "output", "contributions.json"), declarationBytes);
    // Each author compiles against only the public contract archive. Its emitted
    // implementation has type-only imports and an exact portable peer requirement.
    await writeProject(author, name, {}, { [contractName]: "0.0.0" });
    const archive = await selectArchive(await pack(pnpm, author, join(temporary, fixture + "-archives")));
    const source = (await runNativeFile("tar", ["-xOzf", archive, "package/output/index.js"],
      { encoding: "buffer", timeout: 30_000 })).stdout;
    const sourceText = source.toString("utf8");
    assert.deepEqual(Buffer.from(sourceText), source);
    assert.ok(!sourceText.includes(contractName), "The executable must not import its compile-time contract");
    const packedDeclarations = (await runNativeFile("tar", ["-xOzf", archive, "package/output/contributions.json"],
      { encoding: "buffer", timeout: 30_000 })).stdout;
    assert.deepEqual(packedDeclarations, declarationBytes);
    await rm(author, { recursive: true });
    return { archive, source, sourceText, declarationBytes: packedDeclarations };
  }
  const original = await buildAuthor("review-author", authorName);
  const replacementAuthor = await buildAuthor("review-alternate-author", alternateAuthorName);
  const { archive: authorArchive, source, sourceText } = original;
  assert.notDeepEqual(replacementAuthor.source, source, "The two independently written entries must retain distinct emitted bytes");
  assert.deepEqual(replacementAuthor.declarationBytes, declarationBytes, "Both authors implement the same exact public declaration contract");
  const contributions: unknown = JSON.parse(declarationBytes.toString("utf8"));
  assert.ok(Array.isArray(contributions) && contributions.length === 2);
  const [rule, quota] = contributions as [Record<string, unknown>, Record<string, unknown>];
  await rm(contract, { recursive: true });

  const baseSource = "export function review() { return null; }\nexport function publishFinding() { return false; }\n";
  const unrelatedSource = "globalThis.efReviewWitness.evaluations++;\nexport function review() { return \"unrelated control\"; }\n" +
    "export function admitQueue() { return { allowed: false, free: 0 }; }\nexport function publishFinding() { return false; }\n";
  const annotations = { "dev.extension-foundation.contract": reviewArtifactBinding.contract,
    "dev.extension-foundation.revision": String(reviewArtifactBinding.revision), "dev.extension-foundation.loader": reviewArtifactBinding.loader };
  async function publishMetadata(name: string, metadata: string, body = sourceText) {
    const artifact = await registry.publish(name, body, annotations, undefined, metadata);
    return { ...artifact, expected: { ...artifact.expected, ...reviewArtifactBinding } };
  }
  function publish(name: string, id: string, requiredDigest: string | null, contributions: unknown, body = sourceText) {
    return publishMetadata(name, JSON.stringify({ pluginId: `publisher/fixture/${id}`, requiredDigest, contributions }), body);
  }
  const base = await publish("review-base", "a", null, [], baseSource);
  const alternateBase = await publish("review-alternate", "a", null, [], baseSource + "\n// distinct selected revision\n");
  assert.notEqual(base.digest, alternateBase.digest);
  const baseWithRule = await publish("review-base-with-rule", "a", null, contributions, baseSource);
  const extension = await publish("review-extension", "b", base.digest, contributions);
  // A valid signed predecessor distinguishes an ABI refusal from invalid
  // signature/identity controls. Capture succeeds; the new loader refuses it.
  const previous = await registry.publish("review-previous-abi", sourceText, {
    "dev.extension-foundation.contract": "document/review-rule",
    "dev.extension-foundation.revision": "1", "dev.extension-foundation.loader": "document-review-v1",
  }, undefined, JSON.stringify({ pluginId: "publisher/fixture/b", requiredDigest: base.digest, contributions }));
  const previousAbi = { ...previous, expected: { ...previous.expected,
    contract: "document/review-rule", revision: 1, loader: "document-review-v1" } };
  const replacement = await publish("review-replacement", "b", base.digest, contributions, replacementAuthor.sourceText);
  assert.notEqual(extension.digest, replacement.digest);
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
  assert.deepEqual(await readFile(await registry.moduleBlob(replacement)), replacementAuthor.source,
    "The replacement executable must be the second author archive entry");

  const host = join(temporary, "review-host");
  const stagingRoot = join(temporary, "review-staging");
  await mkdir(host);
  await mkdir(stagingRoot);
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "review-metadata-cache"), pnpm,
    { [contractName]: contractArchive, "@extension-foundation/core": coreArchive });
  // Compile the TEST adapter against installed peer archives, then remove its
  // producer before the independent Host compiles and uses the packed adapter.
  const adapter = join(host, "adapter-producer");
  await writeProject(adapter, adapterName, {}, { [contractName]: "0.0.0", "@extension-foundation/core": qualifiedPackageVersion("packages/core") });
  await copyFile(join(repository, "tests", "qualification", "candidate-envelope-v2.ts"), join(adapter, "index.ts"));
  await writeFile(join(adapter, "candidate-envelope-v2-contract.ts"),
    'export type { PointContribution as CandidateEnvelope, ContributionOperation as CandidateOperation } from "@extension-foundation/core";\n');
  await compile(compiler, adapter, ["index.ts", "candidate-envelope-v2-contract.ts"], true);
  const schemaProvenance = await writeStandaloneSchema(repository, adapter, schema);
  await writeFile(join(adapter, "output", "candidate-envelope.schema.json"), schema);
  const adapterArchive = await selectArchive(await pack(pnpm, adapter, join(temporary, "adapter-archives")));
  await rm(adapter, { recursive: true });
  await installConsumer(repository, host, artifactArchive, typesVersion, join(temporary, "review-adapter-metadata-cache"), pnpm,
    { [contractName]: contractArchive, "@extension-foundation/core": coreArchive, [adapterName]: adapterArchive });
  await copyFile(join(fixtures, "review-host.ts"), join(host, "review-host.ts"));
  await copyFile(join(fixtures, "consumer.ts"), join(host, "consumer.ts"));
  await copyFile(join(fixtures, "author-conformance-consumer.ts"), join(host, "author-conformance-consumer.ts"));
  await copyFile(join(fixtures, "review-conformance.ts"), join(host, "review-conformance.ts"));
  await copyFile(join(fixtures, "review-contributions.ts"), join(host, "review-contributions.ts"));
  await writeFile(join(host, "author-inputs.ts"), 'import type { observeAuthors } from "./author-conformance-consumer.js";\nexport const inputs = ' +
    JSON.stringify({ tools: artifactTools, stagingRoot, initial: extension, replacement }) + " satisfies Parameters<typeof observeAuthors>[0];\n");
  await copyFile(join(fixtures, "candidate-schema-consumer.ts"), join(host, "candidate-schema-consumer.ts"));
  await copyFile(join(repository, "docs", "qualification", "candidate-extension-contribution-v2.vectors.json"),
    join(host, "candidate-vectors.json"));
  await writeFile(join(host, "review-contract.ts"), contractAdapter);
  await writeFile(join(host, "candidate-admission.ts"), `export * from "${adapterName}";\n` +
    `export { validateCandidateEnvelope } from "${adapterName}/schema";\n`);
  await writeFile(join(host, "inputs.ts"), 'import type { ReviewInputs } from "./review-host.js";\nexport const inputs = ' +
    JSON.stringify({ tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, base, alternateBase, baseWithRule,
      extension, previousAbi, incompatibleContract, ambiguousMetadata, multipleRules, optionalRule, invalidSettings, operationContractMismatch,
      semanticRefusals, unknownOptional, reordered, unrelated }) + " satisfies ReviewInputs;\n");
  const hostFiles = await compile(compiler, host,
    ["review-host.ts", "consumer.ts", "review-contract.ts", "candidate-admission.ts", "candidate-schema-consumer.ts", "inputs.ts",
      "author-conformance-consumer.ts", "review-conformance.ts", "review-contributions.ts", "author-inputs.ts"], true);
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
    writes: ["Title length 9 exceeds 5"], preflightRefusals: 21, receiverRefusals: 3, unrelatedUnchanged: true, tuplePredicateCalls: 0,
    refusalEvaluations: 0, refusalEffects: 0, actualEvaluations: 6, actualEffects: 1,
    selected: { base: base.digest, extension: extension.digest } });
  const authorExecution = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeAuthors } from "./output/author-conformance-consumer.js"; import { inputs } from "./output/author-inputs.js"; console.log(JSON.stringify(await observeAuthors(inputs)));'],
  { cwd: host, timeout: 60_000, maxBuffer: 1024 * 1024 });
  const authorConformance: unknown = JSON.parse(authorExecution.stdout);
  const cases = ["empty-title", "ascii-boundary", "ascii-over-limit", "utf16-boundary", "utf16-over-limit",
    "formatter-unused-without-finding", "formatter-once-with-finding", "formatter-exception-identity-no-retry",
    "receiver-allow-once", "receiver-deny-once-no-retry", "receiver-exception-identity-no-retry",
    "quota-allowed", "quota-full", "quota-unknown"];
  assert.deepEqual(authorConformance, { profile: "independent-review-author-contract", authors: [
    { name: "initial", digest: extension.digest, moduleDigest: sha256(source), cases },
    { name: "replacement", digest: replacement.digest, moduleDigest: sha256(replacementAuthor.source), cases },
  ], casesPerAuthor: 14, totalCases: 28, actualEvaluations: 2, actualEffects: 2, stagingEmpty: true });
  assert.deepEqual(await readdir(stagingRoot), []);
  const composed = await qualifyComposedReview(repository, temporary, pnpm, artifactArchive, typesVersion,
    { contractArchive, adapterArchive, coreArchive, lmuArchive: join(fixtures, "vendor", "live-module-updates-0.2.0.tgz") },
    { tools: artifactTools, base, initial: extension, replacement, incompatible: incompatibleContract });
  let plannerArchive: string;
  if (retainedCore === undefined) {
    const archives = join(temporary, "project-planner-archives");
    await mkdir(archives);
    await pnpm(["--dir", "packages/artifact-planner", "pack", "--pack-destination", archives], repository);
    plannerArchive = join(archives, "extension-foundation-artifact-planner-0.0.0.tgz");
  } else plannerArchive = join(env.EF_CATALOG_INPUT_ARCHIVE_DIR ?? dirname(retainedCore), "extension-foundation-artifact-planner-0.0.0.tgz");
  const project = await createProjectKit({ repository, directory: join(temporary, "project-review-host"), pnpm,
    archives: { [contractName]: contractArchive, "@extension-foundation/core": coreArchive,
      "@extension-foundation/node-artifact": artifactArchive, "@extension-foundation/artifact-planner": plannerArchive,
      "live-module-updates": join(fixtures, "vendor", projectLmuArchive) } });
  const projectRequests = await publishProjectReview(registry, sourceText, replacementAuthor.sourceText, contributions);
  const projectStaging = join(temporary, "project-review-staging");
  const projectNative = join(temporary, "project-review-native");
  await mkdir(projectStaging);
  await mkdir(projectNative);
  const projectJourney = await runProjectReview(project.directory, { ...projectRequests, tools: artifactTools }, projectStaging, projectNative);
  const durable = env.EF_PROJECT_POSTGRES_BIN === undefined ? undefined : await qualifyDurableProject({
    repository, temporary, pnpm, project, requests: { ...projectRequests, tools: artifactTools },
    bin: env.EF_PROJECT_POSTGRES_BIN,
  });
  const authoringKit = retainedCore === undefined ? await createAuthoringKit({ repository, temporary, pnpm,
    contractArchive, adapterArchive, coreArchive, artifactArchive, referenceAuthorArchive: authorArchive, declarations: declarationBytes,
    composedHost: join(temporary, "composed-review-host"), lmuArchive: join(fixtures, "vendor", "live-module-updates-0.2.0.tgz"), project }) : undefined;
  const evidence = { contractArchive: sha256(await readFile(contractArchive)), adapterArchive: sha256(await readFile(adapterArchive)),
    authorArchive: sha256(await readFile(authorArchive)),
    alternateAuthorArchive: sha256(await readFile(replacementAuthor.archive)),
    alternateExecutable: sha256(replacementAuthor.source), authorConformance, composed, project: { ...project.facts, journey: projectJourney, ...(durable === undefined ? {} : { durable }) },
    coreArchive: sha256(await readFile(coreArchive)), artifactArchive: sha256(await readFile(artifactArchive)),
    executable: sha256(source), declarations: sha256(declarationBytes),
    consumerLock: sha256(await readFile(join(host, "pnpm-lock.yaml"))), schemaProvenance, schemaResult, result,
    ...(authoringKit === undefined ? {} : { authoringKit: { digest: authoringKit.digest, hostArchive: authoringKit.hostArchive,
      manifest: authoringKit.manifest, lock: authoringKit.lock, toolchain: authoringKit.toolchain } }) };
  if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined) {
    assert.ok(isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR));
    await mkdir(env.EF_QUALIFICATION_ARTIFACT_DIR, { recursive: true });
    for (const path of [contractArchive, adapterArchive, authorArchive, replacementAuthor.archive]) {
      await copyFile(path, join(env.EF_QUALIFICATION_ARTIFACT_DIR, basename(path)), constants.COPYFILE_EXCL);
    }
    if (authoringKit !== undefined) {
      await copyFile(authoringKit.archive, join(env.EF_QUALIFICATION_ARTIFACT_DIR, basename(authoringKit.archive)), constants.COPYFILE_EXCL);
      await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "authoring-kit-producer.json"), JSON.stringify(evidence.authoringKit, null, 2), { flag: "wx" });
    }
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "composed-review-journey.json"), JSON.stringify(composed, null, 2), { flag: "wx" });
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "project-review-journey.json"), JSON.stringify(evidence.project, null, 2), { flag: "wx" });
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "candidate-author-journey.json"), JSON.stringify(evidence, null, 2), { flag: "wx" });
  }
  return evidence;
}
