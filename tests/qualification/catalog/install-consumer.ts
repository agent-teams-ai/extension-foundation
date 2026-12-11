import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, stringify } from "yaml";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const snapshotContent = (value: unknown): Record<string, unknown> => {
  const { optional: _optional, ...content } = object(value);
  return content; // Dependency edges are exact; direct TEST tools need not be optional.
};

/** Cold metadata resolution followed by exact reviewed bytes and dependency edges. */
export async function installCatalogConsumer(
  repository: string, directory: string, archives: Readonly<Record<string, string>>,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>, withTufTests: boolean,
): Promise<void> {
  const approved = object(parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")));
  const approvedPackages = object(approved.packages);
  const approvedSnapshots = object(approved.snapshots);
  const root = object(object(approved.importers)["."]);
  const rootTools = object(root.devDependencies);
  const selected = new Set<string>();
  const roots: Record<string, string> = {};
  const pending: string[] = [];
  const tools = withTufTests ? ["@tufjs/canonical-json", "@tufjs/models", "node-or-bun", "@types/node"] : [];
  if (archives["@extension-foundation/node-catalog"]) {
    tools.push("tuf-js");
    if (!tools.includes("@types/node")) tools.push("@types/node");
  }
  if (tools.length) {
    for (const name of tools) {
      const version = object(rootTools[name]).version;
      assert.equal(typeof version, "string");
      roots[name] = (version as string).split("(")[0]!;
      pending.push(name + "@" + version);
    }
  }
  if (archives["@extension-foundation/node-artifact"]) {
    const artifact = object(object(approved.importers)["packages/node-artifact"]);
    const lexer = object(object(artifact.dependencies)["es-module-lexer"]).version;
    assert.equal(typeof lexer, "string");
    pending.push("es-module-lexer@" + lexer);
  }
  if (archives["@extension-foundation/artifact-planner"]) {
    const planner = object(object(approved.importers)["packages/artifact-planner"]);
    const semver = object(object(planner.dependencies).semver).version;
    assert.equal(typeof semver, "string");
    pending.push("semver@" + semver);
  }
  while (pending.length) {
    const key = pending.pop()!;
    if (selected.has(key)) continue;
    const snapshot = object(approvedSnapshots[key]);
    selected.add(key);
    for (const edges of [snapshot.dependencies, snapshot.optionalDependencies]) {
      if (edges === undefined) continue;
      for (const [name, version] of Object.entries(object(edges))) {
        assert.equal(typeof version, "string");
        pending.push(name + "@" + version);
      }
    }
  }
  const overrides: Record<string, string> = {};
  for (const key of selected) {
    const identity = key.split("(")[0]!;
    const index = identity.lastIndexOf("@");
    const name = identity.slice(0, index);
    const version = identity.slice(index + 1);
    assert.ok(overrides[name] === undefined || overrides[name] === version, "The selected TEST closure has one reviewed version per package");
    overrides[name] = version;
  }
  if (overrides["supports-color"]) roots["supports-color"] = overrides["supports-color"];
  const local = Object.fromEntries(Object.entries(archives).map(([name, path]) => [name, "file:" + path]));
  await writeFile(join(directory, "package.json"), JSON.stringify({ name: "independent-catalog-consumer", private: true,
    type: "module", dependencies: local, devDependencies: roots }, null, 2));
  // The admitted packages are deliberately private 0.0.0 artifacts. Bind their
  // dependency to the same supplied archive instead of contacting npm for it.
  await writeFile(join(directory, "pnpm-workspace.yaml"), stringify({ packages: [], overrides: { ...overrides, ...local } }));
  const cache = join(directory, "cold-metadata");
  await mkdir(cache);
  assert.deepEqual(await readdir(cache), []);
  const common = ["--cache-dir", cache, "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  await pnpm(["install", "--lockfile-only", ...common], directory);
  const lock = object(parse(await readFile(join(directory, "pnpm-lock.yaml"), "utf8")));
  const packages = object(lock.packages);
  const snapshots = object(lock.snapshots);
  const registryKeys = new Set([...selected].map(key => key.split("(")[0]!));
  const archiveKeys = new Map<string, string>();
  for (const [name, path] of Object.entries(archives)) {
    const keys = Object.keys(packages).filter(key => key.startsWith(name + "@file:"));
    assert.equal(keys.length, 1);
    const key = keys[0]!;
    archiveKeys.set(name, key);
    assert.equal(object(object(packages[key]).resolution).integrity,
      "sha512-" + createHash("sha512").update(await readFile(path)).digest("base64"));
  }
  assert.deepEqual(Object.keys(packages).sort(), [...registryKeys, ...archiveKeys.values()].sort(), "No undeclared registry package enters the consumer");
  for (const key of registryKeys) {
    assert.deepEqual(object(packages[key]).resolution, object(approvedPackages[key]).resolution, "Unreviewed registry bytes: " + key);
  }
  const localSnapshotKeys: string[] = [];
  for (const [name, key] of archiveKeys) {
    const matches = Object.keys(snapshots).filter(item => item === key || item.startsWith(key + "("));
    assert.equal(matches.length, 1);
    const resolved = matches[0]!;
    localSnapshotKeys.push(resolved);
    if (name === "@extension-foundation/catalog") assert.deepEqual(snapshots[resolved], {});
    else if (name === "@extension-foundation/node-catalog") {
      const dependency = object(object(snapshots[resolved]).dependencies);
      assert.deepEqual(Object.keys(dependency).sort(), ["@extension-foundation/catalog", "tuf-js"]);
      assert.equal(dependency["@extension-foundation/catalog"], archiveKeys.get("@extension-foundation/catalog")?.slice("@extension-foundation/catalog@".length));
      assert.equal("tuf-js@" + dependency["tuf-js"], [...selected].find(item => item.startsWith("tuf-js@")));
    } else if (name === "@extension-foundation/node-artifact") {
      const lexer = [...selected].find(item => item.startsWith("es-module-lexer@"));
      assert.ok(lexer);
      assert.deepEqual(snapshots[resolved], { dependencies: { "es-module-lexer": lexer.slice("es-module-lexer@".length) } });
    } else if (name === "@extension-foundation/artifact-planner") {
      const semver = [...selected].find(item => item.startsWith("semver@"));
      assert.ok(semver);
      assert.deepEqual(snapshots[resolved], { dependencies: { semver: semver.slice("semver@".length) } });
    } else assert.fail("Unadmitted local archive: " + name);
  }
  assert.deepEqual(Object.keys(snapshots).sort(), [...selected, ...localSnapshotKeys].sort(), "The entire installed graph is closed");
  for (const key of selected) assert.deepEqual(snapshotContent(snapshots[key]), snapshotContent(approvedSnapshots[key]), "Unreviewed dependency edges: " + key);
  await pnpm(["install", "--frozen-lockfile", "--offline", ...common], directory);
}
