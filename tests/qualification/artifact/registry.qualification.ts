import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { arch, env, execPath, platform } from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { qualifyGhcrRegistry } from "./ghcr-registry.ts";
import { qualifyHarborRegistry } from "./harbor-registry.ts";
import { artifactEnvironment } from "./artifact-publication.ts";
import { installConsumer } from "./install-consumer.ts";
import { releases, runFile, selectedTools, sha256 } from "./native-tools.ts";
import { publicationSource } from "./publication-source.ts";
import { qualifiedArchiveName } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const profile = env.EF_REGISTRY_PROFILE;
assert.ok(profile === "ghcr" || profile === "harbor", "Select the registry profile explicitly");
const childEnvironment = artifactEnvironment();

test("real registry roundtrip through a cold-installed public artifact package", { timeout: profile === "harbor" ? 1_500_000 : 600_000 }, async context => {
  assert.equal(platform, "linux");
  assert.equal(arch, "x64");
  // A PR workflow checks out its head while GITHUB_SHA names the synthetic
  // merge. Bind the actual source before acquiring tools or registry effects.
  const candidate = (await runFile("git", ["rev-parse", "--verify", "HEAD"],
    { cwd: repository, timeout: 30_000, env: childEnvironment })).stdout.trim();
  assert.match(candidate, /^[0-9a-f]{40}$/u, "The registry receipt requires the actual checkout revision");
  const expectedRevision = env.EF_QUALIFICATION_SOURCE_REVISION;
  if (env.GITHUB_ACTIONS === "true" || expectedRevision !== undefined) {
    assert.ok(expectedRevision !== undefined, "Actions must bind the selected qualification source revision");
    assert.match(expectedRevision, /^[0-9a-f]{40}$/u, "The selected qualification source revision must be an exact commit");
    assert.equal(candidate, expectedRevision, "The registry qualification must execute the selected source revision");
  }
  assert.ok(env.EF_ARTIFACT_TOOLS_DIR);
  const tools = await selectedTools(env.EF_ARTIFACT_TOOLS_DIR);
  const metadata: unknown = JSON.parse(await readFile(join(repository, "node_modules", "typescript", "package.json"), "utf8"));
  assert.ok(object(metadata) && metadata.version === "7.0.2", "Use the exact qualified strict compiler");
  const types: unknown = JSON.parse(await readFile(join(repository, "node_modules", "@types", "node", "package.json"), "utf8"));
  assert.ok(object(types) && typeof types.version === "string");
  const packageManifest: unknown = JSON.parse(await readFile(join(repository, "package.json"), "utf8"));
  assert.ok(object(packageManifest) && typeof packageManifest.packageManager === "string");
  const executable = env.npm_execpath;
  if (executable !== undefined) assert.ok(isAbsolute(executable));
  const pnpm = async (args: readonly string[], cwd: string): Promise<void> => {
    if (executable === undefined) {
      const version = await runFile("pnpm", ["--version"], { cwd, timeout: 30_000, env: childEnvironment });
      assert.equal("pnpm@" + version.stdout.trim(), packageManifest.packageManager);
      await runFile("pnpm", [...args], { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024, env: childEnvironment });
    } else {
      await runFile(execPath, [executable, ...args], { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024, env: childEnvironment });
    }
  };
  const temporary = await mkdtemp(join(dirname(repository), "ef-remote-consumer-"));
  context.after(async () => { await rm(temporary, { recursive: true, force: true }); });
  const archives = join(temporary, "archives");
  const directory = join(temporary, "consumer");
  await mkdir(archives);
  await mkdir(directory);
  if (env.EF_QUALIFICATION_INPUT_ARCHIVE === undefined) {
    await pnpm(["--dir", "packages/node-artifact", "pack", "--pack-destination", archives], repository);
  } else {
    assert.ok(isAbsolute(env.EF_QUALIFICATION_INPUT_ARCHIVE));
    await copyFile(env.EF_QUALIFICATION_INPUT_ARCHIVE, join(archives, qualifiedArchiveName("packages/node-artifact")), constants.COPYFILE_EXCL);
  }
  const names = (await readdir(archives)).filter(name => name.endsWith(".tgz"));
  assert.equal(names.length, 1);
  const name = names[0];
  assert.ok(name);
  const archive = join(archives, name);
  const archiveDigest = sha256(await readFile(archive));
  await installConsumer(repository, directory, archive, types.version, join(temporary, "metadata-cache"), pnpm);
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
      skipLibCheck: false, noEmitOnError: true, declaration: true, outDir: "output",
    },
  }, null, 2));
  const result = profile === "ghcr"
    ? await qualifyGhcrRegistry(repository, temporary, directory, tools, publicationSource)
    : await qualifyHarborRegistry(repository, temporary, directory, tools, publicationSource);
  const receipt = { profile, candidate, runtime: process.version,
    archiveDigest, tools: releases, result };
  context.diagnostic(JSON.stringify(receipt));
  if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined) {
    assert.ok(isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR));
    await mkdir(env.EF_QUALIFICATION_ARTIFACT_DIR, { recursive: true });
    await copyFile(archive, join(env.EF_QUALIFICATION_ARTIFACT_DIR, name), constants.COPYFILE_EXCL);
    await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "registry-" + profile + "-node" + process.versions.node.split(".")[0] + ".json"),
      JSON.stringify(receipt, null, 2) + "\n", { flag: "wx" });
  }
});
