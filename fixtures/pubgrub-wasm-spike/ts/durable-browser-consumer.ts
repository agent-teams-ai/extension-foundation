import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { retainReviewedTypebox } from "./portable-consumer.ts";
import { qualifiedArchiveName, qualifiedPackageVersion } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";

interface RegistryPin { readonly name: string; readonly version: string; readonly integrity: string; readonly sha256?: string }
interface RetainedFixture { readonly name: string; readonly version: string; readonly file: string; readonly sha256: string; readonly base64: string }
interface Cohort {
  readonly schemaVersion: 1; readonly source: string; readonly qualifiedRun: number; readonly artifactId: number; readonly artifactSha256: string;
  readonly publication: null | { readonly run: number; readonly source: string; readonly registrySha256: string; readonly integrity: string };
  readonly lmu: RegistryPin; readonly gm: readonly RegistryPin[]; readonly fixtures: readonly RetainedFixture[];
}
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const integrity = (bytes: Uint8Array) => "sha512-" + createHash("sha512").update(bytes).digest("base64");
export interface DurableBrowserConsumer {
  readonly directory: string;
  readonly cohort: readonly { readonly name: string; readonly version: string; readonly sha256: string; readonly integrity: string }[];
  readonly provenance: { readonly source: string; readonly releaseRun: number; readonly qualifiedRun: number; readonly artifactId: number };
  readonly identity: {
    readonly compiler: string; readonly node: string; readonly lockSha256: string;
    readonly compilerInputCount: number; readonly bundleSha256: string;
    readonly bundleInputs: Readonly<Record<string, string>>;
  };
  readonly dispose: () => Promise<void>;
}

/** Separate installed test root, no change to the planner-only or core/catalog-only dependency proof. */
export async function prepareDurableBrowserConsumer(root: string, retained: string): Promise<DurableBrowserConsumer> {
  const repository = resolve(root, "../..");
  const source = join(repository, "fixtures/packaged-browser");
  const selected = JSON.parse(await readFile(join(source, "cohort.json"), "utf8")) as Cohort;
  assert.equal(selected.schemaVersion, 1);
  // The maintained source packet has its own declaration authority, separate
  // from the root workspace. The exact installed manifest replaces each
  // declared dependency with its independently verified local archive.
  const declaration = JSON.parse(await readFile(join(source, "package.json"), "utf8")) as {
    readonly name: string; readonly version: string; readonly private: boolean; readonly type: string;
    readonly dependencies: Readonly<Record<string, string>>;
  };
  assert.equal(declaration.name, "@ef-qualification/durable-browser-consumer");
  assert.equal(declaration.version, "0.0.0");
  assert.equal(declaration.private, true); assert.equal(declaration.type, "module");
  assert.deepEqual(declaration.dependencies, { "@extension-foundation/core": "workspace:*",
    ...Object.fromEntries([selected.lmu, ...selected.gm, ...selected.fixtures].map(pin => [pin.name, pin.version])) });
  assert.match(selected.source, /^[a-f0-9]{40}$/u);
  assert.ok(selected.publication !== null, "browser-lmu-release-not-confirmed");
  const publication = selected.publication;
  assert.equal(publication.source, selected.source);
  assert.equal(publication.registrySha256, selected.lmu.sha256);
  assert.equal(publication.integrity, selected.lmu.integrity);
  assert.ok(Number.isSafeInteger(publication.run) && publication.run > 0);
  assert.deepEqual([selected.lmu, ...selected.gm].map(pin => [pin.name, pin.version]), [
    ["live-module-updates", "0.5.0"], ["@get-modular/core", "0.8.0"], ["@get-modular/assembly", "0.8.0"], ["@get-modular/resources", "0.2.2"]]);
  assert.deepEqual(selected.fixtures.map(pin => [pin.name, pin.version, pin.file]), [
    ["@fixture/portable-document", "0.0.0", "fixture-portable-document-0.0.0.tgz"],
    ["@fixture/portable-document-gm", "0.0.0", "fixture-portable-document-gm-0.0.0.tgz"]]);
  const directory = await mkdtemp(join(tmpdir(), "ef-durable-browser-"));
  const executor = createProcessExecutor(createNodeProcessAdapter());
  try {
    const archiveDirectory = join(directory, "archives"); await mkdir(archiveDirectory);
    const cache = join(directory, "npm-cache"); await mkdir(cache);
    const dependencies: Record<string, string> = {};
    const cohort: { name: string; version: string; sha256: string; integrity: string }[] = [];
    async function retain(name: string, version: string, path: string, expectedSha?: string, expectedIntegrity?: string) {
      const bytes = await readFile(path);
      if (expectedSha !== undefined) assert.equal(digest(bytes), expectedSha, "browser-archive-sha256-mismatch:" + name);
      if (expectedIntegrity !== undefined) assert.equal(integrity(bytes), expectedIntegrity, "browser-archive-integrity-mismatch:" + name);
      dependencies[name] = "file:" + path;
      cohort.push({ name, version, sha256: digest(bytes), integrity: integrity(bytes) });
    }
    const coreArchiveName = qualifiedArchiveName("packages/core");
    const core = join(archiveDirectory, coreArchiveName);
    await copyFile(join(retained, coreArchiveName), core);
    await retain("@extension-foundation/core", qualifiedPackageVersion("packages/core"), core);
    // Exact ordinary registry versions; the upstream CI's repacked GM archives
    // are not substituted for the published GM bytes from the reviewed locks.
    for (const pin of [selected.lmu, ...selected.gm]) {
      const filename = pin.name.replace(/^@/u, "").replaceAll("/", "-") + "-" + pin.version + ".tgz";
      const command = await executor.run({ command: "npm", args: ["pack", pin.name + "@" + pin.version, "--ignore-scripts",
        "--pack-destination", archiveDirectory, "--cache", cache, "--registry", "https://registry.npmjs.org"],
        cwd: directory, timeoutMs: 60_000, strictUtf8: true });
      assert.equal(command.exitCode, 0, "browser-registry-archive-unavailable:" + pin.name); assert.equal(command.signal, null);
      await retain(pin.name, pin.version, join(archiveDirectory, filename), pin.sha256, pin.integrity);
    }
    for (const fixture of selected.fixtures) {
      const bytes = Buffer.from(fixture.base64, "base64");
      assert.equal(bytes.toString("base64"), fixture.base64); assert.equal(digest(bytes), fixture.sha256);
      const path = join(archiveDirectory, fixture.file); await writeFile(path, bytes, { flag: "wx" });
      await retain(fixture.name, fixture.version, path, fixture.sha256);
    }
    assert.deepEqual(Object.keys(dependencies).sort(), Object.keys(declaration.dependencies).sort(), "browser-declared-cohort-mismatch");
    await writeFile(join(directory, "package.json"), JSON.stringify({ name: declaration.name, version: declaration.version,
      private: declaration.private, type: declaration.type, dependencies }, null, 2) + "\n");
    const typebox = await retainReviewedTypebox(repository, cache, archiveDirectory);
    const flags = ["--ignore-scripts", "--no-audit", "--no-fund", "--offline", "--engine-strict", "--strict-peer-deps", "--cache", cache];
    const metadata = await executor.run({ command: "npm", args: ["install", "--package-lock-only", ...flags], cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(metadata.exitCode, 0, "browser-cold-metadata-failed"); assert.equal(metadata.signal, null);
    const lockBytes = await readFile(join(directory, "package-lock.json"));
    const lock = JSON.parse(lockBytes.toString("utf8")) as { lockfileVersion: number; packages: Record<string, { version?: string; integrity?: string }> };
    assert.equal(lock.lockfileVersion, 3);
    assert.deepEqual(Object.keys(lock.packages).sort(), ["", ...cohort.map(pin => "node_modules/" + pin.name), "node_modules/typebox"].sort());
    assert.equal(lock.packages["node_modules/typebox"]?.version, typebox.version);
    assert.equal(lock.packages["node_modules/typebox"]?.integrity, typebox.integrity);
    for (const pin of cohort) {
      const entry = lock.packages["node_modules/" + pin.name]; assert.ok(entry);
      assert.equal(entry.version, pin.version); assert.equal(entry.integrity, pin.integrity);
    }
    const installed = await executor.run({ command: "npm", args: ["ci", ...flags], cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(installed.exitCode, 0, "browser-cold-install-failed"); assert.equal(installed.signal, null);
    assert.deepEqual(await readFile(join(directory, "package-lock.json")), lockBytes);
    for (const pin of cohort) {
      const rootPath = await realpath(join(directory, "node_modules", pin.name)); assert.ok(rootPath.startsWith(directory + sep));
      const manifest = JSON.parse(await readFile(join(rootPath, "package.json"), "utf8")) as { name: string; version: string };
      assert.equal(manifest.name, pin.name); assert.equal(manifest.version, pin.version);
    }
    assert.deepEqual((await readdir(join(directory, "node_modules"))).filter(name => !name.startsWith(".")).sort(), ["@extension-foundation", "@fixture", "@get-modular", "live-module-updates", "typebox"]);
    await copyFile(join(source, "profile.ts"), join(directory, "profile.ts"));
    await writeFile(join(directory, "bootstrap.ts"), [
      'import { attachDurableBrowser, type DurableBrowserApi } from "./profile.js";',
      'declare global { interface Window { __efDurableBrowser?: DurableBrowserApi; __efDurableError?: string } }',
      'try { window.__efDurableBrowser = await attachDurableBrowser("ef-durable-browser-v1"); }',
      'catch { window.__efDurableError = "durable-browser-bootstrap-failed"; }', ""
    ].join("\n"));
    await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true,
      noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noImplicitOverride: true, skipLibCheck: false,
      module: "NodeNext", moduleResolution: "NodeNext", target: "ES2024", lib: ["ES2024", "ESNext.Disposable", "DOM", "DOM.Iterable"], types: [] }, files: ["profile.ts", "bootstrap.ts"] }) + "\n");
    const compiler = join(root, "node_modules/typescript/bin/tsc");
    const version = await executor.run({ command: process.execPath, args: [compiler, "--version"],
      cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(version.exitCode, 0); assert.equal(version.signal, null);
    assert.equal(version.stdout.trim(), "Version 7.0.2");
    const declarations = await executor.run({ command: process.execPath, args: [compiler,
      "--project", join(directory, "tsconfig.json"), "--listFiles"], cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(declarations.exitCode, 0, "durable-browser-installed-declarations-failed"); assert.equal(declarations.signal, null);
    const files = declarations.stdout.trim().split(/\r?\n/u);
    // TS7 emits its native compiler's actual standard-library paths. Do not
    // admit arbitrary declarations outside the isolated installed consumer.
    const compilerRoot = join(repository, "node_modules") + sep;
    const standardLibrary = /\/node_modules\/(?:typescript|@typescript\/typescript-linux-x64)\/lib\/lib\.[a-z0-9.]+\.d\.ts$/u;
    assert.ok(files.every(path => path.startsWith(directory + sep) ||
      (path.startsWith(compilerRoot) && standardLibrary.test(path))), "browser-declarations-source-fallback");
    assert.ok(files.includes(join(directory, "node_modules/@extension-foundation/core/dist/index.d.ts")));
    assert.ok(files.includes(join(directory, "node_modules/live-module-updates/dist/browser.d.ts")));
    assert.deepEqual(files.filter(path => !/\.d\.[cm]?ts$/u.test(path)).sort(),
      [join(directory, "bootstrap.ts"), join(directory, "profile.ts")].sort());
    const bundle = await build({ absWorkingDir: directory, entryPoints: ["bootstrap.ts"], outfile: join(directory, "durable.js"),
      bundle: true, format: "esm", platform: "browser", target: "es2024", metafile: true });
    const inputs = Object.keys(bundle.metafile.inputs).map(path => resolve(directory, path));
    assert.ok(inputs.every(path => path.startsWith(directory + sep)), "browser-bundle-source-fallback");
    for (const pin of cohort) assert.ok(inputs.some(path => path.startsWith(join(directory, "node_modules", pin.name) + sep)), "browser-package-not-used:" + pin.name);
    assert.ok(inputs.includes(join(directory, "node_modules/live-module-updates/dist/browser.js")));
    assert.ok(Object.values(bundle.metafile.outputs).every(output => output.imports.every(item => !item.external)), "browser-unclosed-import");
    const bundleInputs = Object.fromEntries(await Promise.all(inputs.sort().map(async path =>
      [relative(directory, path), digest(await readFile(path))] as const)));
    const identity = { compiler: version.stdout.trim(), node: process.version, lockSha256: digest(lockBytes),
      compilerInputCount: files.length, bundleSha256: digest(await readFile(join(directory, "durable.js"))), bundleInputs };
    assert.deepEqual(await readFile(join(directory, "package-lock.json")), lockBytes);
    return { directory, cohort, identity, provenance: { source: selected.source, releaseRun: publication.run,
      qualifiedRun: selected.qualifiedRun, artifactId: selected.artifactId }, dispose: () => rm(directory, { recursive: true, force: true }) };
  } catch (cause) { await rm(directory, { recursive: true, force: true }); throw cause; }
}
