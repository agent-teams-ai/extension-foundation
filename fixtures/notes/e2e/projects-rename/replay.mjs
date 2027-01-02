import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [gmRepo, archiveInput, pnpmCli] = process.argv.slice(2);
if (gmRepo === undefined || archiveInput === undefined || pnpmCli === undefined) {
  throw new Error("Usage: node replay.mjs <GM checkout> <archive directory> <pnpm 11.20.0 CLI>");
}
const fixture = import.meta.dirname;
const notes = join(fixture, "../..");
const efRepo = join(notes, "../..");
const gm = await realpath(gmRepo);
const archiveDirectory = await realpath(archiveInput);
const pnpm = await realpath(pnpmCli);
const revision = "bd046dfb66b909f89bb8d924fe1eb5d1964c25d9";
const gmSources = "tests/qualification/consumer-fixtures/projects-history/src";
const archiveNames = {
  "@extension-foundation/core": "extension-foundation-core-0.2.0.tgz",
  "@extension-foundation/host": "extension-foundation-host-0.2.0.tgz",
  "@extension-foundation/kit": "extension-foundation-kit-0.2.0.tgz",
  "@notes/app-contract": "notes-app-contract-0.0.0.tgz",
  "@get-modular/assembly": "get-modular-assembly-0.9.0.tgz",
  "@get-modular/core": "get-modular-core-0.9.0.tgz",
  "@get-modular/resources": "get-modular-resources-0.3.0.tgz",
};

const archivePins = {
  "extension-foundation-core-0.2.0.tgz": "8e6c2d5f6c8a6d0e9d00f5aa490de27c5b38a48bf8a4637b037cd5134d8ea674",
  "extension-foundation-host-0.2.0.tgz": "935cf18f1da14396fab9fc95b5e8eb44b1a3adc022b6abdf994ddbc5cb0fad0d",
  "extension-foundation-kit-0.2.0.tgz": "9fb554ace5515174ff8367d438d44ec6a9d4182749f31425bd63f999b6bfb10e",
  "notes-app-contract-0.0.0.tgz": "00b086f9e67fb6091048d9daa89a3027f623466d30c49e4501551030cea0afff",
  "get-modular-assembly-0.9.0.tgz": "f90a3d31064cc09cc9fe16eee57c9d4018439cfb760aa6fc6caac717ddf0a11d",
  "get-modular-core-0.9.0.tgz": "28af90220718db68f400362dfb081302631803ea37401ebf0c8e1d61326ff63f",
  "get-modular-resources-0.3.0.tgz": "aab43a315247050ac2315913bdbcbce6304196265b940d367d86042810266a7b",
  "acme-projects-1.0.0.plugin.tgz": "0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453",
  "bob-history-1.0.0.plugin.tgz": "51535560318fc2c68b58d38524e763f4990847ae50683b4e5e9d705b99a81024",
};

function run(command, args, cwd, { input, env = process.env } = {}) {
  const report = spawnSync(command, args, { cwd, input, env, timeout: 120_000, maxBuffer: 32 * 1024 * 1024 });
  if (report.error) throw report.error;
  if (report.status !== 0) throw new Error(report.stdout.toString() + report.stderr.toString());
  return report.stdout;
}

const node = process.execPath;
const work = await mkdtemp(join(tmpdir(), "ef-projects-rename-install-"));
const packs = join(work, "archives");
const specifiers = Object.fromEntries(Object.entries(archiveNames)
  .map(([name, file]) => [name, "file:../archives/" + file]));
const appDeps = ["@extension-foundation/core", "@extension-foundation/host", "@notes/app-contract",
  "@get-modular/assembly", "@get-modular/core", "@get-modular/resources"];
const authorDeps = ["@extension-foundation/core", "@extension-foundation/kit"];
const packages = names => Object.fromEntries(names.map(name => [name, specifiers[name]]));

async function prepare(directory, app) {
  const root = app ? join(directory, "src") : directory;
  await mkdir(root, { recursive: true });
  const npm = app
    ? { name: "projects-rename-test-host", dependencies: {
      ...packages(appDeps), "@mikro-orm/core": "7.2.14", "@mikro-orm/sqlite": "7.2.14",
    } }
    : { name: "@qualification/projects-rename", displayName: "Projects rename TEST", version: "1.0.0",
      dependencies: packages(authorDeps) };
  npm.dependencies.typebox = "1.4.12";
  const devDependencies = app
    ? { "@types/better-sqlite3": "9.6.0", "@types/node": "24.19.1", typescript: "7.0.2" }
    : { typescript: "7.0.2" };
  await writeFile(join(directory, "package.json"), JSON.stringify({ ...npm, private: true, type: "module", devDependencies }));
  let workspace = "minimumReleaseAge: 0\noverrides:\n" + Object.entries(specifiers)
    .map(([name, specifier]) => `  '${name}': '${specifier}'\n`).join("");
  if (app) {
    await cp(join(efRepo, "patches"), join(directory, "patches"), { recursive: true });
    workspace += "patchedDependencies:\n  '@mikro-orm/core@7.2.14': patches/@mikro-orm__core@7.2.14.patch\n";
  }
  await writeFile(join(directory, "pnpm-workspace.yaml"), workspace);
  const compilerOptions = {
    target: "ES2024", module: app ? "NodeNext" : "preserve", moduleResolution: app ? "NodeNext" : "bundler",
    lib: ["ES2024", "DOM"], types: app ? ["node"] : [], strict: true, noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true, skipLibCheck: false, noEmit: true, allowImportingTsExtensions: true,
  };
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions, include: [app ? "src" : "*.ts"] }));
  const sources = app ? ["connector", "read-stored", "scenario.test"] : ["plugin", "rename"];
  for (const name of ["contract", ...sources]) await cp(join(fixture, name + ".ts.fixture"), join(root, name + ".ts"));
  run(node, [pnpm, "--pm-on-fail=ignore", "install", "--offline", "--ignore-scripts",
    "--ignore-pnpmfile", "--strict-peer-dependencies"], directory);
}

try {
  if (run(node, [pnpm, "--pm-on-fail=ignore", "--version"], work).toString().trim() !== "11.20.0") {
    throw new Error("The installed TEST qualification requires pnpm 11.20.0");
  }
  await mkdir(packs);
  for (const [filename, expected] of Object.entries(archivePins)) {
    const bytes = await readFile(join(archiveDirectory, filename));
    if (createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error("Unexpected archive " + filename);
    await writeFile(join(packs, filename), bytes);
  }
  const app = join(work, "app");
  const author = join(work, "author");
  await prepare(author, false);
  await prepare(app, true);
  await cp(join(notes, "src/app.ts"), join(app, "src/app.ts"));
  await cp(join(notes, "src/db"), join(app, "src/db"), { recursive: true });
  const projects = join(app, "src/projects-history");
  await mkdir(projects);
  run("tar", ["-xf", "-", "-C", projects, "--strip-components=5"], work,
    { input: run("git", ["archive", revision, gmSources], gm) });
  for (const cwd of [author, app]) run(node, ["node_modules/typescript/bin/tsc", "--pretty", "false"], cwd);
  const build = run(node, ["node_modules/@extension-foundation/kit/dist/cli.js", "pack", "--trust-project",
    "--out", packs, "--json"], author);
  const archive = JSON.parse(build.toString());
  if (!archive.ok || !archive.complete || !archive.file) throw new Error(build.toString());
  process.stdout.write(run(node, ["--test", "--test-reporter=tap", "src/scenario.test.ts"], app, { env: {
    ...process.env, PROJECTS_RENAME_ARCHIVES: packs, PROJECTS_RENAME_PLUGIN: archive.file,
  } }));
} finally {
  await rm(work, { force: true, recursive: true });
}
