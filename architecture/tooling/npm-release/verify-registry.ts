// Installs the released versions from the public npm registry into a clean
// project outside the repository, then type-checks and runs registry-consumer.ts.
//
//   node architecture/tooling/npm-release/verify-registry.ts <release.json> <evidence.json>
//
// The consumer has no workspace, no lockfile and no repository node_modules.
import assert from "node:assert/strict";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { copyFile, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { env, execPath, versions } from "node:process";
import { fileURLToPath } from "node:url";
import { releasedPackages } from "../../checks/plugin-qualification/qualification-profile.ts";

interface ReleasePackage { readonly name: string; readonly version: string; readonly integrity: string }

const root = fileURLToPath(new URL("../../..", import.meta.url));
// Only a pre-publication rehearsal points this at a disposable local registry.
const registry = env["EF_RELEASE_REGISTRY"] ?? "https://registry.npmjs.org/";
const compiler = join(root, "node_modules", "typescript", "bin", "tsc");

const [releasePath, evidencePath] = process.argv.slice(2);
if (releasePath === undefined || evidencePath === undefined) throw new Error("usage: verify-registry.ts <release.json> <evidence.json>");
const release = JSON.parse(await readFile(releasePath, "utf8")) as { repository: string; source: string; packages: ReleasePackage[] };
assert.deepEqual(Array.isArray(release.packages) ? release.packages.map(item => item.name).toSorted() : undefined,
  releasedPackages().map(entry => entry.name).toSorted(), "release.json names exactly the released packages");
const typesNode = (JSON.parse(await readFile(join(root, "node_modules", "@types", "node", "package.json"), "utf8")) as { version: string }).version;

const consumer = await realpath(await mkdtemp(join(tmpdir(), "ef-registry-consumer-")));
assert.ok(!consumer.startsWith(root.endsWith(sep) ? root : root + sep), "consumer must live outside the repository");
const executor = createProcessExecutor(createNodeProcessAdapter());
const environment = { ...Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
  npm_config_userconfig: join(consumer, ".npmrc"), npm_config_registry: registry };
const execute = (command: string, args: readonly string[]) => executor.run({ command, args, cwd: consumer,
  environment, timeoutMs: 300_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 });
const run = async (command: string, args: readonly string[]): Promise<string> => {
  const result = await execute(command, args);
  if (result.exitCode !== 0 || result.signal !== null) throw new Error("registry consumer command failed: " + command);
  return result.stdout;
};
try {
  await writeFile(join(consumer, ".npmrc"), "");
  await writeFile(join(consumer, "package.json"), `${JSON.stringify({ name: "ef-registry-consumer", private: true, type: "module",
    dependencies: Object.fromEntries(release.packages.map(item => [item.name, item.version])),
    devDependencies: { "@types/node": typesNode } }, null, 2)}\n`);
  // The publisher reads each version document back, but the install metadata a
  // client receives can lag for a few minutes after upload. Wait only for that.
  for (let attempt = 1; ; attempt += 1) {
    const installed = await execute("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-online", "--cache", join(consumer, ".npm-cache")]);
    if (installed.exitCode === 0 && installed.signal === null) break;
    if (attempt === 10 || installed.exitCode !== 1 || installed.signal !== null ||
        !/^npm (?:ERR!|error) code (?:ETARGET|E404)\r?$/mu.test(installed.stderr)) {
      throw new Error("registry consumer install failed");
    }
    await new Promise(resolve => setTimeout(resolve, 30_000));
  }
  await run("npm", ["ls", "--all"]);

  const lock = JSON.parse(await readFile(join(consumer, "package-lock.json"), "utf8")) as
    { packages: Record<string, { version?: string; integrity?: string; resolved?: string }> };
  const installed = [];
  for (const item of release.packages) {
    const entry = lock.packages[`node_modules/${item.name}`];
    const file = `${item.name.slice(item.name.indexOf("/") + 1)}-${item.version}.tgz`;
    assert.ok(entry !== undefined, `${item.name} is installed`);
    assert.equal(entry.version, item.version, `${item.name} version`);
    assert.equal(entry.integrity, item.integrity, `${item.name} registry bytes equal the qualified archive`);
    assert.equal(entry.resolved, `${registry}${item.name}/-/${file}`, `${item.name} came from the public registry`);
    installed.push({ name: item.name, version: item.version, integrity: item.integrity, resolved: entry.resolved });
  }
  const foundation = Object.keys(lock.packages).filter(path => path.includes("@extension-foundation/"));
  assert.deepEqual(foundation.sort(), release.packages.map(item => `node_modules/${item.name}`).sort(),
    "one installed copy of each package and no other Foundation package");

  await copyFile(join(root, "architecture", "tooling", "npm-release", "registry-consumer.ts"), join(consumer, "consumer.ts"));
  const strict = { target: "ES2024", lib: ["ES2024"], types: ["node"], strict: true, noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true, skipLibCheck: false, verbatimModuleSyntax: true };
  await writeFile(join(consumer, "tsconfig.nodenext.json"), JSON.stringify({ compilerOptions: { ...strict,
    module: "NodeNext", moduleResolution: "NodeNext", outDir: "out", rootDir: "." }, files: ["consumer.ts"] }));
  await writeFile(join(consumer, "tsconfig.bundler.json"), JSON.stringify({ compilerOptions: { ...strict,
    module: "ESNext", moduleResolution: "Bundler", noEmit: true }, files: ["consumer.ts"] }));
  await run(execPath, [compiler, "--project", "tsconfig.nodenext.json", "--pretty", "false"]);
  await run(execPath, [compiler, "--project", "tsconfig.bundler.json", "--pretty", "false"]);
  const scenario: unknown = JSON.parse((await run(execPath, [join(consumer, "out", "consumer.js")])).trim().split("\n").at(-1)!);

  const evidence = { schemaVersion: 1, kind: "extension-foundation-registry-install", repository: release.repository,
    source: release.source, registry, node: versions.node, npm: (await run("npm", ["--version"])).trim(),
    typescript: (await run(execPath, [compiler, "--version"])).trim(), typesNode, packages: installed,
    typecheck: ["NodeNext", "Bundler"], scenario };
  await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { flag: "wx" });
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  await rm(consumer, { recursive: true, force: true });
}
