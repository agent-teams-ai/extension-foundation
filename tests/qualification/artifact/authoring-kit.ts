import { titleAuthoringProfile, titleSupplementFiles, type AuthoringSnapshot, type TitleSupplementManifest } from "./authoring-actions.ts";
import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { build } from "esbuild";
import { installCatalogConsumer } from "../catalog/install-consumer.ts";
import { adapterName, contractName, pack, writeProject, type Pnpm } from "./author-project.ts";
import { runFile, sha256 } from "./native-tools.ts";
import { copyProjectKit, type ProjectKit } from "./project-packet.ts";
import { qualifiedPackageVersion } from "../../../architecture/checks/admission-evidence/qualification-profile.ts";
import { authoringHostFile, authoringHostName, authoringKitFile, authoringKitFiles, authoringFixturePeers, authoringFoundationPeers, authoringKitProfile, authoringRegistryPeers,
  type AuthoringKitArchive, type AuthoringKitManifest } from "../../fixtures/packaged-artifact/authoring-kit-profile.ts";

/** Capture compiled owner fixtures once; no producer checkout is shipped or used. */
export async function createAuthoringKit(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm;
  readonly coreArchive: string; readonly artifactArchive: string; readonly contractArchive: string;
  readonly adapterArchive: string; readonly referenceAuthorArchive: string; readonly declarations: Uint8Array;
  readonly composedHost: string; readonly lmuArchive: string;
  readonly project: ProjectKit;
  readonly titleAuthoring?: { readonly snapshot: AuthoringSnapshot; readonly contractArchive: string };
}) {
  const { repository, temporary, pnpm } = input;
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
  for (const [source, output] of [
    [join(repository, "tests/qualification/artifact/authoring-kit-cli.ts"), "review-author.mjs"],
    [join(repository, "tests/qualification/artifact/install-native-tools.ts"), "install-native-tools.mjs"],
  ] as const) {
    await build({ absWorkingDir: repository, entryPoints: [source], outfile: join(kit, output), bundle: true,
      platform: "node", format: "esm", target: "node26.12", packages: "external", logLevel: "silent",
      ...(output === "review-author.mjs" ? { banner: {
        js: 'const loadTitleAuthorContract = () => import("./title-authoring/contract.mjs");',
      } } : {}) });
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
  return { archive, digest: sha256(await readFile(archive)), hostArchive: archiveFacts[authoringHostName]!,
    manifest: sha256(await readFile(join(kit, "kit.json"))), lock: sha256(await readFile(join(kit, "pnpm-lock.yaml"))),
    toolchain: facts.toolchain, ...(titleSupplement === undefined ? {} : { titleAuthoring: titleSupplement }) };
}


/** Optional TEST supplement; the ordinary kit route and semantic profile remain independent. */
async function writeTitleAuthoringSupplement(kit: string, input: {
  readonly snapshot: AuthoringSnapshot; readonly contractArchive: string;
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
    'From the parent kit directory run `node review-author.mjs --title-profile discover --scope <scope> --revision <snapshot-revision>`.\n' +
    'Use `describe` for contract references or `check --metadata <your-metadata.json>` for bounded inert declaration checking.\n' +
    'Start with starter.ts. Implement a warning for [BUG] without a parenthesized component.\n' +
    'Synthetic acceptance: `[BUG] (UI) Empty title` passes; `[BUG] Empty title` warns; `Empty title` passes.\n' +
    'Build metadata with Core createPointContribution(titleRulePoint, titleRuleBinding, {id,payload:{label:"Component",message:"Add a component name"}}).\n' +
    'Metadata validation does not prove a package signature, selected graph, permission or execution.\n' +
    'The current supplement supports scoped discovery, contract reference and metadata check only. Archive preview, try and update need a qualified same-target runtime.\n', { flag: "wx" });
  const files = Object.fromEntries(await Promise.all(titleSupplementFiles.map(async file =>
    [file, sha256(await readFile(join(directory, file)))]))) as TitleSupplementManifest["files"];
  const manifest: TitleSupplementManifest = { profile: titleAuthoringProfile,
    parentKitDigest: sha256(await readFile(join(kit, "kit.json"))), files };
  const manifestBytes = JSON.stringify(manifest, null, 2);
  await writeFile(join(directory, "supplement.json"), manifestBytes, { flag: "wx" });
  return { profile: titleAuthoringProfile, contractDigest, manifest: sha256(Buffer.from(manifestBytes)),
    parentKitDigest: manifest.parentKitDigest };
}
