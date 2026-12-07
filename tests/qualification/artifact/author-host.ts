import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { execPath } from "node:process";
import { installConsumer } from "./install-consumer.ts";
import { runFile, sha256 } from "./native-tools.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";

type Registry = Awaited<ReturnType<typeof createRegistryFixture>>;
type Pnpm = (args: readonly string[], cwd: string) => Promise<void>;
const contractName = "@ef-qualification/document-review-contract";
const authorName = "@ef-qualification/document-review-author";

async function writeProject(directory: string, name: string, dependencies: Record<string, string> = {}) {
  await mkdir(directory);
  await writeFile(join(directory, "package.json"), JSON.stringify({
    name, version: "0.0.0", private: true, type: "module", files: ["output"],
    exports: { ".": { types: "./output/index.d.ts", import: "./output/index.js" } }, dependencies,
  }, null, 2));
}

async function compile(compiler: string, directory: string, files: readonly string[], nodeTypes: boolean) {
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"],
      types: nodeTypes ? ["node"] : [], strict: true, noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true, skipLibCheck: false, noEmitOnError: true,
      declaration: true, outDir: "output",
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
  assert.ok(!lock.includes("@extension-foundation/") && !lock.includes(authorName + "@"));
}

export async function qualifyIndependentAuthor(
  repository: string, temporary: string, registry: Registry, pnpm: Pnpm,
  artifactArchive: string, typesVersion: string, tools: { readonly oras: { readonly path: string; readonly digest: string }; readonly cosign: { readonly path: string; readonly digest: string } },
  retainedCore: string | undefined,
) {
  const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
  const fixtures = join(repository, "tests", "fixtures", "packaged-artifact");
  const contract = join(temporary, "review-contract");
  await writeProject(contract, contractName);
  await copyFile(join(fixtures, "review-contract.ts"), join(contract, "index.ts"));
  await compile(compiler, contract, ["index.ts"], false);
  const contractArchive = await pack(pnpm, contract, join(temporary, "contract-archives"));
  const contractEntries = (await runFile("tar", ["-tzf", contractArchive], { timeout: 30_000 })).stdout;
  assert.ok(contractEntries.includes("package/output/index.d.ts"));
  assert.ok(!contractEntries.includes("review-author") && !contractEntries.includes("review-host"));

  const author = join(temporary, "review-author");
  await writeProject(author, authorName, { [contractName]: `file:${contractArchive}` });
  await copyFile(join(fixtures, "review-author.ts"), join(author, "index.ts"));
  const contractAdapter = `export type { ReviewPlugin, ReviewSettings } from "${contractName}";\n`;
  await writeFile(join(author, "review-contract.ts"), contractAdapter);
  await installContractOnly(pnpm, author);
  const authorFiles = await compile(compiler, author, ["index.ts", "review-contract.ts"], false);
  assert.ok(authorFiles.some(file => file.includes("document-review-contract") && file.endsWith("index.d.ts")));
  assert.ok(authorFiles.every(file => !file.includes(`${sep}packages${sep}core${sep}src${sep}`) &&
    !file.includes(`${sep}packages${sep}node-artifact${sep}src${sep}`)));
  const authorArchive = await pack(pnpm, author, join(temporary, "author-archives"));
  // Publish the actual emitted entry extracted from the independently packed archive.
  const source = (await runFile("tar", ["-xOzf", authorArchive, "package/output/index.js"],
    { encoding: "buffer", timeout: 30_000 })).stdout;
  const sourceText = source.toString("utf8");
  assert.deepEqual(Buffer.from(sourceText), source);
  assert.ok(!sourceText.includes(contractName), "The executable must not import its compile-time contract");

  const baseSource = "export function review() { return null; }\nexport function publishFinding() { return false; }\n";
  const unrelatedSource = "export function review() { return \"unrelated control\"; }\nexport function publishFinding() { return false; }\n";
  const annotations = { "dev.extension-foundation.contract": "document/review-rule",
    "dev.extension-foundation.revision": "1", "dev.extension-foundation.loader": "document-review-v1" };
  async function publishMetadata(name: string, metadata: string, body = sourceText) {
    const artifact = await registry.publish(name, body, annotations, undefined, metadata);
    return { ...artifact, expected: { ...artifact.expected, contract: "document/review-rule", revision: 1, loader: "document-review-v1" } };
  }
  function publish(name: string, id: string, requiredDigest: string | null, contributions: unknown, body = sourceText) {
    return publishMetadata(name, JSON.stringify({ pluginId: `publisher/fixture/${id}`, requiredDigest, contributions }), body);
  }
  const rule = (limit: number) => [
    { id: "document/title-length", contract: "document/review-rule", revision: 1, required: true, payload: { limit } },
  ];
  const base = await publish("review-base", "a", null, [], baseSource);
  const alternateBase = await publish("review-alternate", "a", null, [], baseSource + "\n// distinct selected revision\n");
  assert.notEqual(base.digest, alternateBase.digest);
  const baseWithRule = await publish("review-base-with-rule", "a", null, rule(80), baseSource);
  const extension = await publish("review-extension", "b", base.digest, rule(80));
  const incompatibleContract = await publish("review-incompatible", "b", base.digest, [
    { id: "document/title-length", contract: "document/review-rule", revision: 2, required: true, payload: { limit: 80 } },
  ]);
  // Genuine signed controls: JSON.parse alone would silently select the last
  // duplicate field, and the generic matcher correctly permits distinct IDs.
  const ambiguousMetadata = await publishMetadata("review-ambiguous",
    `{"pluginId":"publisher/fixture/b","requiredDigest":${JSON.stringify(base.digest)},"contributions":[],"contributions":${JSON.stringify(rule(80))}}`);
  const multipleRules = await publish("review-multiple", "b", base.digest, [
    ...rule(80), { id: "document/second-rule", contract: "document/review-rule", revision: 1, required: true, payload: { limit: 5 } },
  ]);
  const optionalRule = await publish("review-optional-rule", "b", base.digest, rule(80).map(entry => ({ ...entry, required: false })));
  const invalidSettings = await publish("review-invalid", "b", base.digest, rule(0));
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
  await copyFile(join(fixtures, "review-host.ts"), join(host, "review-host.ts"));
  await copyFile(join(fixtures, "consumer.ts"), join(host, "consumer.ts"));
  await writeFile(join(host, "review-contract.ts"), contractAdapter);
  await writeFile(join(host, "inputs.ts"), 'import type { ReviewInputs } from "./review-host.js";\nexport const inputs = ' +
    JSON.stringify({ tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, base, alternateBase, baseWithRule,
      extension, incompatibleContract, ambiguousMetadata, multipleRules, optionalRule, invalidSettings, unrelated }) + " satisfies ReviewInputs;\n");
  const hostFiles = await compile(compiler, host, ["review-host.ts", "consumer.ts", "review-contract.ts", "inputs.ts"], true);
  assert.ok(hostFiles.some(file => file.includes("document-review-contract") && file.endsWith("index.d.ts")));
  for (const name of ["core", "node-artifact"]) {
    assert.ok(hostFiles.some(file => file.includes(`@extension-foundation${sep}${name}`) && file.endsWith("index.d.ts")));
    assert.ok(hostFiles.every(file => !file.includes(`${sep}packages${sep}${name}${sep}src${sep}`)));
  }
  const observed = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeReview } from "./output/review-host.js"; import { inputs } from "./output/inputs.js"; console.log(JSON.stringify(await observeReview(inputs)));'],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.deepEqual(await readdir(stagingRoot), []);
  const result: unknown = JSON.parse(observed.stdout);
  assert.deepEqual(result, { finding: "Title length 9 exceeds 5", omitted: [], capabilityOmissions: ["document/format"],
    writes: ["Title length 9 exceeds 5"], preflightRefusals: 12, receiverRefusals: 3, unrelatedUnchanged: true,
    selected: { base: base.digest, extension: extension.digest } });
  return { contractArchive: sha256(await readFile(contractArchive)), authorArchive: sha256(await readFile(authorArchive)),
    coreArchive: sha256(await readFile(coreArchive)), artifactArchive: sha256(await readFile(artifactArchive)),
    executable: sha256(source), result };
}
