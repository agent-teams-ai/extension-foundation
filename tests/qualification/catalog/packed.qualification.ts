import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runFile, sha256 } from "../artifact/native-tools.ts";
import { installCatalogConsumer } from "./install-consumer.ts";
import { qualifyCatalogMigration } from "./migration.ts";
import { qualifyCatalogCustody } from "./custody-qualification.ts";
import { qualifiedArchiveName } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";
import { publishedPackArguments } from "../../../architecture/checks/plugin-qualification/core-peer.ts";

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
const names = ["catalog", "node-catalog"] as const;
const archiveName = (name: typeof names[number]): string => qualifiedArchiveName(`packages/${name}`);
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

async function pnpm(args: readonly string[], cwd: string): Promise<void> {
  if (process.env.EF_CATALOG_INPUT_ARCHIVE_DIR !== undefined) {
    await runFile("pnpm", args, { cwd, timeout: 120_000 });
  } else {
    const executable = process.env.npm_execpath;
    assert.ok(executable && isAbsolute(executable), "Run through the pinned pnpm");
    await runFile(process.execPath, [executable, ...args], { cwd, timeout: 120_000 });
  }
}

async function compile(directory: string, files: readonly string[], nodeTypes: boolean): Promise<void> {
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: {
    target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: nodeTypes ? ["node"] : [],
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false,
    noEmitOnError: true, declaration: true, rewriteRelativeImportExtensions: true, outDir: "output",
  }, files }, null, 2));
  const built = await runFile(process.execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000 });
  const inputs = built.stdout.trim().split(/\r?\n/u);
  for (const name of nodeTypes ? names : ["catalog"]) {
    assert.ok(inputs.some(path => path.includes("@extension-foundation") && path.includes(name) && path.endsWith("index.d.ts")), "Use installed public declarations");
    assert.ok(inputs.every(path => !path.includes(`${sep}packages${sep}${name}${sep}src${sep}`)), "Checkout source cannot satisfy the consumer");
  }
  if (!nodeTypes) assert.ok(inputs.every(path => !path.includes("@types/node") && !path.includes("@tufjs") && !path.includes("tuf-js")), "Portable declarations require no Node or TUF types");
}

async function roots(directory: string, packages: readonly string[]): Promise<void> {
  const expected = {
    "@extension-foundation/catalog": ["CatalogRefusal", "assertCatalogCandidateCaptures", "assertCatalogSource", "catalogByteLimit", "catalogTarget",
      "createCatalogRouter", "parseCatalogSnapshot", "resolveCatalogCandidates", "resolveCatalogRelease", "selectCatalogRelease"],
    "@extension-foundation/node-catalog": ["bootstrapCatalogCache", "readCatalog", "readCatalogBundle"],
  };
  const code = `
    import assert from "node:assert/strict";
    const originalFetch = globalThis.fetch;
    let network = 0;
    globalThis.fetch = async () => { network++; throw new Error("Import attempted I/O"); };
    const values = [];
    for (const name of ${JSON.stringify(packages)}) {
      const value = await import(name);
      values.push({ name, keys: Object.keys(value).sort(), resolved: import.meta.resolve(name) });
      await assert.rejects(import(name + "/dist/index.js"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    }
    globalThis.fetch = originalFetch;
    assert.equal(network, 0);
    console.log(JSON.stringify(values));
  `;
  const result = await runFile(process.execPath, ["--input-type=module", "-e", code], { cwd: directory, timeout: 30_000 });
  const values: unknown = JSON.parse(result.stdout);
  assert.ok(Array.isArray(values));
  for (const value of values) {
    assert.ok(object(value) && typeof value.name === "string" && typeof value.resolved === "string");
    assert.deepEqual(value.keys, expected[value.name as keyof typeof expected].toSorted());
    const entry = await realpath(fileURLToPath(value.resolved));
    assert.ok(entry.startsWith(join(directory, "node_modules") + sep), "The package root must resolve inside the independent installation");
  }
}

test("one exact catalog pair supports portable and strict TUF consumers on the selected Node runtime", { timeout: 300_000 }, async context => {
  const temporary = await mkdtemp(join(dirname(repository), "ef-catalog-consumer-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  const input = process.env.EF_CATALOG_INPUT_ARCHIVE_DIR;
  const archives = join(temporary, "archives");
  await mkdir(archives);
  const installed: Record<string, string> = {};
  for (const name of names) {
    if (input === undefined) await pnpm(["--dir", "packages/" + name, "pack", "--pack-destination", archives,
      ...publishedPackArguments], repository);
    else {
      assert.ok(isAbsolute(input));
      await copyFile(join(input, archiveName(name)), join(archives, archiveName(name)), constants.COPYFILE_EXCL);
    }
    installed["@extension-foundation/" + name] = join(archives, archiveName(name));
  }
  assert.deepEqual((await readdir(archives)).sort(), names.map(archiveName).sort());
  const portable = join(temporary, "portable");
  await mkdir(portable);
  await installCatalogConsumer(repository, portable, { "@extension-foundation/catalog": installed["@extension-foundation/catalog"]! }, pnpm, false);
  await copyFile(join(repository, "tests/fixtures/packaged-catalog/portable-consumer.ts"), join(portable, "consumer.ts"));
  await compile(portable, ["consumer.ts"], false);
  await roots(portable, ["@extension-foundation/catalog"]);
  const observation = await runFile(process.execPath, ["--input-type=module", "-e",
    'import { observe } from "./output/consumer.js"; console.log(JSON.stringify(await observe()));'], { cwd: portable, timeout: 30_000 });
  assert.deepEqual(JSON.parse(observation.stdout), { authority: "authority.team", artifact: "registry.example/plugins/review@sha256:" + "a".repeat(64),
    calls: 1, expired: "catalog-not-current", frozen: true, window: "window.portable", eligible: 1 });

  const node = join(temporary, "node");
  await mkdir(node);
  await installCatalogConsumer(repository, node, installed, pnpm, true);
  for (const name of ["catalog.test.ts", "repository-fixture.ts", "consumer.ts", "migration-consumer.ts", "custody-host.ts", "custody-consumer.ts"]) {
    await copyFile(join(repository, "tests/qualification/catalog", name), join(node, name));
  }
  await compile(node, ["catalog.test.ts", "repository-fixture.ts", "consumer.ts", "migration-consumer.ts", "custody-host.ts", "custody-consumer.ts"], true);
  await roots(node, Object.keys(installed));
  const campaign = await runFile(process.execPath, ["--test", "--test-concurrency=1", "--test-reporter=tap", "output/catalog.test.js"], { cwd: node, timeout: 120_000 });
  assert.match(campaign.stdout, /# fail 0\r?\n/u);
  assert.match(campaign.stdout, /# tests 14\r?\n/u);
  assert.match(campaign.stdout, /# pass 14\r?\n/u);
  assert.match(campaign.stdout, /# skipped 0\r?\n/u);
  assert.match(campaign.stdout, /# cancelled 0\r?\n/u);
  context.diagnostic(campaign.stdout);
  const migration = await qualifyCatalogMigration(repository, temporary, node, pnpm, compile);
  context.diagnostic("Actual retained schema-1 to schema-2 migration: " + JSON.stringify(migration));
  const custody = await qualifyCatalogCustody(temporary, node);
  context.diagnostic("Actual TEST Host custody and recovery: " + JSON.stringify(custody));

  const retained = process.env.EF_QUALIFICATION_ARTIFACT_DIR;
  if (retained !== undefined) {
    assert.ok(isAbsolute(retained));
    await mkdir(retained, { recursive: true });
    for (const name of names) await copyFile(installed["@extension-foundation/" + name]!, join(retained, archiveName(name)), constants.COPYFILE_EXCL);
    await writeFile(join(retained, "catalog-qualification.json"), JSON.stringify({
      schemaVersion: 1, runtime: process.version, portableConsumer: "PASS", tufTests: 14, tufPass: 14, tufFail: 0, tufSkip: 0,
      archives: await Promise.all(names.map(async name => ({ name: archiveName(name), sha256: sha256(await readFile(installed["@extension-foundation/" + name]!)) }))),
      publicRoots: "independent archive installation", types: "strict installed declarations", sourceFallback: false, migration, custody,
    }, null, 2) + "\n", { flag: "wx" });
  }
  for (const name of names) context.diagnostic(name + " archive " + sha256(await readFile(installed["@extension-foundation/" + name]!)) + "; Node " + process.version + "; cold installed consumer PASS");
});
