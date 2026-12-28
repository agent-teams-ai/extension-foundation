import { capturedTitleModules } from "./title-authoring-module-bundle.ts";
import { titleRuntimeDigest, titleAuthoringProfile, titleSupplementFiles, type AuthoringSnapshot, type TitleSupplementManifest, type TitleExecutableBridgeFacts } from "./authoring-actions.ts";
import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { build } from "esbuild";
import { installCatalogConsumer, installOfflineWithCore } from "../catalog/install-consumer.ts";
import { adapterName, compile, contractName, pack, writeProject, type Pnpm } from "./author-project.ts";
import { runFile, sha256 } from "./native-tools.ts";
import { copyProjectKit, type ProjectKit } from "./project-packet.ts";
import { qualifiedPackageVersion } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";
import { authoringHostFile, authoringHostName, authoringKitFile, authoringKitFiles, authoringFixturePeers, authoringFoundationPeers, authoringKitProfile, authoringRegistryPeers,
  type AuthoringKitArchive, type AuthoringKitManifest } from "../../fixtures/packaged-artifact/authoring-kit-profile.ts";
import { titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

/** Capture compiled owner fixtures once; no producer checkout is shipped or used. */
export async function createAuthoringKit(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm;
  readonly coreArchive: string; readonly artifactArchive: string; readonly contractArchive: string;
  readonly adapterArchive: string; readonly referenceAuthorArchive: string; readonly declarations: Uint8Array;
  readonly composedHost: string; readonly lmuArchive: string;
  readonly project: ProjectKit;
  readonly titleAuthoring?: { readonly snapshot: AuthoringSnapshot; readonly contractArchive: string;
    readonly executableBridge?: { readonly modulePath: string; readonly facts: TitleExecutableBridgeFacts };
    readonly watTemplate?: { readonly sourcePath: string; readonly digest: string } };
}) {
  const { repository, temporary, pnpm } = input;
  assert.ok(input.titleAuthoring?.executableBridge === undefined || input.titleAuthoring.watTemplate !== undefined,
    "An executable title author profile requires its qualified WAT starter");
  const kit = join(temporary, "review-authoring-kit");
  const producer = join(temporary, "review-authoring-host-producer");
  const peers: Record<string, string> = { ...authoringFixturePeers };
  for (const name of authoringFoundationPeers) peers[name] = qualifiedPackageVersion(`packages/${name.slice("@extension-foundation/".length)}`);
  const versionOf = async (name: string) => {
    const value = JSON.parse(await readFile(join(repository, "node_modules", name, "package.json"), "utf8")) as { version: string };
    assert.match(value.version, /^\d+\.\d+\.\d+$/u);
    return value.version;
  };
  for (const name of authoringRegistryPeers) peers[name] = await versionOf(name);
  await writeProject(producer, authoringHostName, {}, peers);
  await mkdir(join(producer, "output"));
  for (const name of ["fixtures", "tests"]) {
    await cp(join(input.composedHost, "output", name), join(producer, "output", name), { recursive: true, errorOnExist: true });
  }
  // The legacy Host retains the complete type-only ProjectKitEvidence closure.
  // These constants select no Title runtime archive or optional SQL dependency.
  for (const name of ["project-kit-profile", "title-kit-profile"]) {
    for (const extension of ["js", "d.ts"]) assert.ok((await readFile(join(producer, "output", "tests", "fixtures",
      "packaged-artifact", `${name}.${extension}`))).length > 0, "Missing retained profile leaf: " + name);
  }
  const publicEntry = 'export { observeExternalAuthors } from "./tests/fixtures/packaged-artifact/author-conformance-consumer.js";\n' +
    'export { ReviewContractCaseError, reviewCaseNames } from "./tests/fixtures/packaged-artifact/review-conformance.js";\n' +
    'export { observeComposedReview } from "./fixtures/composed-review-consumer/index.js";\n' +
    'export { observeDisabledReviewRestart } from "./fixtures/composed-review-consumer/orderly-restart.js";\n' +
    'export { runAuthoringHost } from "./fixtures/composed-review-consumer/authoring-host.js";\n';
  await writeFile(join(producer, "output", "index.js"), publicEntry);
  await writeFile(join(producer, "output", "index.d.ts"), publicEntry);
  await copyFile(join(repository, "LICENSE"), join(producer, "LICENSE"));
  const hostArchive = await pack(pnpm, producer, join(temporary, "review-authoring-host-archives"));
  assert.equal(basename(hostArchive), authoringHostFile);
  await rm(producer, { recursive: true });
  await mkdir(join(kit, "archives"), { recursive: true });
  const sources = { [contractName]: input.contractArchive, [adapterName]: input.adapterArchive,
    "@extension-foundation/core": input.coreArchive, "@extension-foundation/node-artifact": input.artifactArchive,
    "live-module-updates": input.lmuArchive, [authoringHostName]: hostArchive };
  const archives: Record<string, string> = {};
  const archiveFacts: Record<string, AuthoringKitArchive> = {};
  for (const [name, source] of Object.entries(sources)) {
    const destination = join(kit, "archives", basename(source));
    await copyFile(source, destination, constants.COPYFILE_EXCL);
    archives[name] = destination;
    archiveFacts[name] = { file: basename(source), digest: sha256(await readFile(destination)) };
  }
  await copyFile(input.referenceAuthorArchive, join(kit, "archives", basename(input.referenceAuthorArchive)), constants.COPYFILE_EXCL);
  await installCatalogConsumer(repository, kit, archives, pnpm, false, join(kit, "cold-metadata"), authoringKitProfile);
  const rootManifest = JSON.parse(await readFile(join(repository, "package.json"), "utf8")) as { packageManager: string };
  const manifestPath = join(kit, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Record<string, unknown>;
  await writeFile(manifestPath, JSON.stringify({ ...manifest, name: "review-authoring-kit", version: "0.0.0",
    packageManager: rootManifest.packageManager, scripts: { check: "node review-author.mjs", "native:install": "node install-native-tools.mjs" } }, null, 2));
  // Capture trusted producer inputs once; lazy execution never reopens their packet pathnames.
  const capturedContract = input.titleAuthoring === undefined ? undefined : Buffer.from((await runFile("tar",
    ["-xOzf", input.titleAuthoring.contractArchive, "package/output/index.js"], { timeout: 30_000 })).stdout);
  const capturedCoordinator = input.titleAuthoring?.executableBridge === undefined ? undefined
    : await readFile(input.titleAuthoring.executableBridge.modulePath);
  assert.ok(capturedContract === undefined || capturedContract.length <= 65_536);
  assert.ok(capturedCoordinator === undefined || capturedCoordinator.length <= 65_536);
  if (capturedCoordinator !== undefined) assert.equal(sha256(capturedCoordinator), input.titleAuthoring?.executableBridge?.facts.moduleDigest);
  for (const [source, output] of [
    [join(repository, "tests/qualification/artifact/authoring-kit-cli.ts"), "review-author.mjs"],
    [join(repository, "tests/qualification/artifact/install-native-tools.ts"), "install-native-tools.mjs"],
  ] as const) {
    await build({ absWorkingDir: repository, entryPoints: [source], outfile: join(kit, output), bundle: true,
      platform: "node", format: "esm", target: "node26.12", packages: "external", logLevel: "silent",
      ...(output === "review-author.mjs" ? {
        inject: ["title-authoring-loaders"], plugins: [capturedTitleModules(capturedContract, capturedCoordinator)],
        banner: { js: 'const expectedTitleRuntimeDigest = ' + JSON.stringify(input.titleAuthoring?.executableBridge === undefined
          ? undefined : titleRuntimeDigest(input.titleAuthoring.executableBridge.facts)) + ';' },
      } : {}) });
  }
  await writeFile(join(kit, "run-host.mjs"), 'import assert from "node:assert/strict";\n' +
    'import { fileURLToPath } from "node:url";\n' +
    `import { runAuthoringHost } from "${authoringHostName}";\n` +
    'assert.ok(process.argv.length === 4 || process.argv.length === 5 && process.argv[4] === "restart");\n' +
    'await runAuthoringHost(fileURLToPath(new URL(".", import.meta.url)), process.argv[2], process.argv[3], process.argv[4] === "restart");\n');
  await mkdir(join(kit, "starter", "src"), { recursive: true });
  const fixtures = join(repository, "tests", "fixtures", "packaged-artifact");
  await copyFile(join(fixtures, "review-authoring-starter.ts"), join(kit, "starter", "src", "index.ts"));
  await copyFile(join(fixtures, "review-authoring-finding.ts"), join(kit, "starter", "src", "review-authoring-finding.ts"));
  await writeFile(join(kit, "starter", "src", "review-contract.ts"), `export type { QuotaPlugin, ReviewPlugin } from "${contractName}";\n`);
  await writeFile(join(kit, "starter", "package.json"), JSON.stringify({ name: "my-review-provider", version: "0.0.0", private: true, type: "module" }, null, 2));
  await writeFile(join(kit, "starter", "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2024", module: "NodeNext",
    moduleResolution: "NodeNext", lib: ["ES2024"], types: [], strict: true, noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true, skipLibCheck: false, noEmit: true }, include: ["src/**/*.ts"] }, null, 2));
  await writeFile(join(kit, "contributions.json"), input.declarations);
  await copyFile(join(repository, "LICENSE"), join(kit, "LICENSE"));
  const guide = await readFile(join(repository, "packages", "README.md"), "utf8");
  const guideStart = guide.indexOf("### Build a contract-only review author\n");
  assert.ok(guideStart >= 0, "The kit must retain its owning author guide");
  const followingGuide = guide.slice(guideStart).search(/\n#{1,3} /u);
  await writeFile(join(kit, "README.md"), guide.slice(guideStart, followingGuide < 0 ? undefined : guideStart + followingGuide).trim() + "\n");
  await copyProjectKit(input.project, join(kit, "project"));
  const files = Object.fromEntries(await Promise.all(authoringKitFiles.map(async name => [name, sha256(await readFile(join(kit, name)))]))) as AuthoringKitManifest["files"];
  const facts: AuthoringKitManifest = { profile: authoringKitProfile, archives: archiveFacts,
    referenceAuthor: { file: basename(input.referenceAuthorArchive), digest: sha256(await readFile(input.referenceAuthorArchive)) },
    declarations: sha256(input.declarations), files, project: input.project.facts, toolchain: { node: process.version, pnpm: rootManifest.packageManager,
      typescript: await versionOf("typescript"), esbuild: await versionOf("esbuild") } };
  await writeFile(join(kit, "kit.json"), JSON.stringify(facts, null, 2));
  const titleSupplement = input.titleAuthoring === undefined ? undefined
    : await writeTitleAuthoringSupplement(kit, input.titleAuthoring);
  const archive = join(temporary, authoringKitFile);
  await runFile("tar", ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "-czf", archive,
    "-C", kit, "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "review-author.mjs", "run-host.mjs",
    "install-native-tools.mjs", "kit.json", "contributions.json", "archives", "starter", "project", "README.md", "LICENSE",
    ...(input.titleAuthoring === undefined ? [] : ["title-authoring"])], { timeout: 30_000 });
  const titleAuthorPackage = input.titleAuthoring?.executableBridge === undefined ? undefined : await createTitleAuthorPackage({
    repository, temporary, pnpm, sourceKit: kit, coreArchive: input.coreArchive, artifactArchive: input.artifactArchive,
    ...(input.titleAuthoring.watTemplate === undefined ? {} : { watTemplate: input.titleAuthoring.watTemplate }),
  });
  return { archive, digest: sha256(await readFile(archive)), hostArchive: archiveFacts[authoringHostName]!,
    manifest: sha256(await readFile(join(kit, "kit.json"))), lock: sha256(await readFile(join(kit, "pnpm-lock.yaml"))),
    toolchain: facts.toolchain, ...(titleSupplement === undefined ? {} : { titleAuthoring: { ...titleSupplement,
      ...(titleAuthorPackage === undefined ? {} : { authorPackage: titleAuthorPackage }) } }) };
}


/** Optional TEST supplement; the ordinary kit route and semantic profile remain independent. */
export async function writeTitleAuthoringSupplement(kit: string, input: {
  readonly snapshot: AuthoringSnapshot; readonly contractArchive: string;
  readonly executableBridge?: { readonly modulePath: string; readonly facts: TitleExecutableBridgeFacts };
}) {
  const contractDigest = sha256(await readFile(input.contractArchive));
  assert.ok(input.snapshot.points.every(point => point.contractDigest === contractDigest),
    "The selected point facts must bind the actual standalone contract archive");
  const directory = join(kit, "title-authoring");
  await mkdir(directory);
  await copyFile(input.contractArchive, join(directory, "contract.tgz"), constants.COPYFILE_EXCL);
  for (const [member, file] of [["package/output/index.js", "contract.mjs"], ["package/output/index.d.ts", "contract.d.ts"]] as const) {
    const extracted = await runFile("tar", ["-xOzf", input.contractArchive, member], { timeout: 30_000 });
    assert.ok(Buffer.byteLength(extracted.stdout) <= 65_536, "The public contract exceeds the supplement budget");
    await writeFile(join(directory, file), extracted.stdout, { flag: "wx" });
  }
  await writeFile(join(directory, "snapshot.json"), JSON.stringify(input.snapshot), { flag: "wx" });
  await writeFile(join(directory, "starter.ts"),
    'import type { TitleRule } from "@ef-qualification/title-rule-contract";\n' +
    '// Implement only your rule. The Host supplies synthetic TEST titles.\n' +
    'export const check: TitleRule["check"] = (_title) => null;\n', { flag: "wx" });
  await writeFile(join(directory, "README.md"),
    '# Title-rule author TEST supplement\n\n' +
    'Install contract.tgz into your own project. It contains types and trusted metadata descriptors, no Host implementation.\n' +
    'Read snapshot.json for exact scope, selected publisher/release, target and revision. An incomplete snapshot does not establish absence.\n' +
    'From the title-only package run `node review-title-author.mjs discover --scope <scope> --revision <snapshot-revision>`.\n' +
    'The parent kit also exposes these commands through `node review-author.mjs --title-profile <action>`.\n' +
    'Use `describe` for exact public contract references and `create --input <author-input.json>` to construct metadata without hand-written coordinates.\n' +
    'An author input is {"id":"test/bug-component","payload":{"label":"Component","message":"BUG title needs a component"}}.\n' +
    'Save the returned metadata array as declarations.json. `check --metadata declarations.json` performs inert schema validation.\n' +
    '`check --metadata declarations.json --source rule.wat --operation <id>` explicitly prepares and signs a TEST candidate through the separate runtime endpoint.\n' +
    'Linux TEST file access accepts direct-child regular, single-link files in the trusted author root only. Nested paths, symlinks and hard links are unsupported. The Host pins the author directory before publishing the endpoint and retains that handle until all captures close.\n' +
    'A failed or stale preparation terminally invalidates this finite authoring session; inspect its original receipt and ask the owner for a fresh session. `preview`, `try` and `update` reuse that prepared candidate with the same scope, revision, operation, source and metadata flags. Preview never compiles or invokes it.\n' +
    'Use `explain --reason <reason-code>` for scoped repair instructions. Never repeat an operation after an unknown outcome.\n' +
    'For wasm32/extism-v1, copy starter.wat to rule.wat and implement the warning. The TS starter documents semantic and metadata types.\n' +
    'Synthetic acceptance: `[BUG] (UI) Empty title` passes; `[BUG] Empty title` warns; `Empty title` passes.\n' +
    'Build metadata with Core createPointContribution(titleRulePoint, titleRuleBinding, {id,payload:{label:"Component",message:"BUG title needs a component"}}).\n' +
    'Metadata validation does not prove a package signature, selected graph, permission or execution.\n' +
    'Executable actions require the separately installed TEST runtime pinned in the trusted generated CLI and recorded in supplement.json; the legacy kit runtime is not used.\n' +
    'Tool output measures author tool calls and fact bytes. Model context size and manual fixes are measured by the independent trial operator, never inferred by the tool.\n', { flag: "wx" });
  if (input.executableBridge !== undefined) {
    assert.ok(input.executableBridge.facts.lmuVersion === "0.4.0" || input.executableBridge.facts.lmuVersion === titleLmuVersion, "Title TEST execution must retain one explicitly qualified closed runtime cohort");
    const module = await readFile(input.executableBridge.modulePath);
    assert.equal(sha256(module), input.executableBridge.facts.moduleDigest);
    assert.ok(module.length <= 65_536);
    await writeFile(join(directory, "test-coordinator.mjs"), module, { flag: "wx" });
  }
  const files = Object.fromEntries(await Promise.all(titleSupplementFiles.map(async file =>
    [file, sha256(await readFile(join(directory, file)))]))) as TitleSupplementManifest["files"];
  const manifest: TitleSupplementManifest = { profile: titleAuthoringProfile,
    parentKitDigest: sha256(await readFile(join(kit, "kit.json"))), files,
    ...(input.executableBridge === undefined ? {} : { runtime: input.executableBridge.facts }) };
  const manifestBytes = JSON.stringify(manifest, null, 2);
  await writeFile(join(directory, "supplement.json"), manifestBytes, { flag: "wx" });
  return { profile: titleAuthoringProfile, contractDigest, manifest: sha256(Buffer.from(manifestBytes)),
    parentKitDigest: manifest.parentKitDigest };
}


/** Cold author delivery contains public material and a finite endpoint, never either Host's sources or runtime closure. */
export async function createTitleAuthorPackage(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm; readonly sourceKit: string;
  readonly coreArchive: string; readonly artifactArchive: string;
  readonly watTemplate?: { readonly sourcePath: string; readonly digest: string };
}) {
  assert.ok(input.watTemplate, "An executable author profile requires the qualified public WAT template");
  const directory = join(input.temporary, "title-author-facing");
  const producer = join(input.temporary, "title-author-cli-producer");
  await mkdir(directory);
  await cp(join(input.sourceKit, "title-authoring"), join(directory, "title-authoring"), { recursive: true, errorOnExist: true });
  const nodeTypes = JSON.parse(await readFile(join(input.repository, "node_modules/@types/node/package.json"), "utf8")) as { version: string };
  await writeProject(producer, "@ef-qualification/title-author-cli-producer", {
    "@extension-foundation/core": `file:${input.coreArchive}`,
    "@extension-foundation/node-artifact": `file:${input.artifactArchive}`, "@types/node": nodeTypes.version,
  });
  const maintainedSources = ["tests/qualification/artifact/authoring-actions.ts", "tests/qualification/artifact/title-authoring-cli.ts",
    "tests/fixtures/packaged-artifact/title-authoring-session.ts", "tests/fixtures/packaged-artifact/title-host-policy.ts",
    "tests/fixtures/packaged-artifact/title-chain-inputs.ts", "tests/fixtures/packaged-artifact/title-kit-profile.ts"] as const;
  for (const file of maintainedSources) {
    const destination = join(producer, file);
    await mkdir(join(destination, ".."), { recursive: true });
    await copyFile(join(input.repository, file), destination);
  }
  await installOfflineWithCore(input.repository, producer, input.pnpm);
  const compilerInputs = await compile(join(input.repository, "node_modules/typescript/bin/tsc"), producer,
    ["tests/qualification/artifact/title-authoring-cli.ts", "tests/qualification/artifact/authoring-actions.ts"], true, true);
  const sourceSupplement = JSON.parse(await readFile(join(input.sourceKit, "title-authoring/supplement.json"), "utf8")) as TitleSupplementManifest;
  const expectedRuntime = sourceSupplement.runtime === undefined ? undefined : titleRuntimeDigest(sourceSupplement.runtime);
  const capturedContract = await readFile(join(directory, "title-authoring/contract.mjs"));
  assert.equal(sha256(capturedContract), sourceSupplement.files["contract.mjs"]);
  const capturedCoordinator = sourceSupplement.runtime === undefined ? undefined
    : await readFile(join(directory, "title-authoring/test-coordinator.mjs"));
  if (capturedCoordinator !== undefined) assert.equal(sha256(capturedCoordinator), sourceSupplement.runtime?.moduleDigest);
  assert.ok(capturedContract.length <= 65_536 && (capturedCoordinator === undefined || capturedCoordinator.length <= 65_536));
  await build({ absWorkingDir: producer, entryPoints: ["tests/qualification/artifact/title-authoring-cli.ts"],
    outfile: join(directory, "review-title-author.mjs"), bundle: true, platform: "node", format: "esm", target: "node26.12",
    inject: ["title-authoring-loaders"], plugins: [capturedTitleModules(capturedContract, capturedCoordinator)],
    banner: { js: 'const expectedTitleRuntimeDigest = ' + JSON.stringify(expectedRuntime) + ';' }, logLevel: "silent" });
  const template = await readFile(input.watTemplate.sourcePath);
  assert.equal(sha256(template), input.watTemplate.digest);
  assert.ok(template.length <= 4096);
  await writeFile(join(directory, "starter.wat"), template, { flag: "wx" });
  await writeFile(join(directory, "package.json"), JSON.stringify({ name: "@ef-qualification/title-authoring-test", version: "0.0.0",
    private: true, type: "module", scripts: { tool: "node review-title-author.mjs" } }, null, 2), { flag: "wx" });
  await copyFile(join(directory, "title-authoring/README.md"), join(directory, "README.md"));
  await copyFile(join(input.repository, "LICENSE"), join(directory, "LICENSE"));
  const publicFiles = ["package.json", "review-title-author.mjs", "README.md", "LICENSE", "starter.wat"];
  const files = Object.fromEntries(await Promise.all(publicFiles.map(async file => [file, sha256(await readFile(join(directory, file)))])));
  const provenance = { profile: "title-author-facing-test-v1", sourceKitManifest: sha256(await readFile(join(input.sourceKit, "kit.json"))),
    coreArchive: sha256(await readFile(input.coreArchive)), runtimeDigest: expectedRuntime, files,
    sourceDigests: Object.fromEntries(await Promise.all(maintainedSources.map(async file => [file, sha256(await readFile(join(producer, file)))]))) };
  await writeFile(join(directory, "kit.json"), JSON.stringify(provenance, null, 2), { flag: "wx" });
  const manifestPath = join(directory, "title-authoring/supplement.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as TitleSupplementManifest;
  await writeFile(manifestPath, JSON.stringify({ ...manifest, parentKitDigest: sha256(await readFile(join(directory, "kit.json"))) }, null, 2));
  await rm(producer, { recursive: true });
  const archive = join(input.temporary, "title-author-facing.tgz");
  await runFile("tar", ["--sort=name", "--mtime=@0", "--owner=0", "--group=0", "--numeric-owner", "-czf", archive,
    "-C", directory, ...publicFiles, "kit.json", "title-authoring"], { timeout: 30_000 });
  return { archive, digest: sha256(await readFile(archive)), manifest: sha256(await readFile(manifestPath)),
    coreArchive: provenance.coreArchive, watTemplate: input.watTemplate.digest, compilerInputs };
}
