import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";

function fields(value: unknown): ReadonlyMap<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return new Map(Object.entries(value));
}

/** Resolve cold metadata normally, then admit only the already reviewed package bytes. */
export async function installConsumer(
  repository: string,
  directory: string,
  archive: string,
  typesVersion: string,
  cacheDirectory: string,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>,
  extraArchives: Readonly<Record<string, string>> = {},
): Promise<void> {
  const approved = fields(parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")));
  const approvedPackages = fields(approved.get("packages"));
  const approvedSnapshots = fields(approved.get("snapshots"));
  const artifactImporter = fields(fields(approved.get("importers")).get("packages/node-artifact"));
  const lexer = fields(fields(artifactImporter.get("dependencies")).get("es-module-lexer")).get("version");
  const nodeKey = `@types/node@${typesVersion}`;
  const undici = fields(fields(approvedSnapshots.get(nodeKey)).get("dependencies")).get("undici-types");
  assert.ok(typeof lexer === "string" && /^\d+\.\d+\.\d+$/u.test(lexer));
  assert.ok(typeof undici === "string" && /^\d+\.\d+\.\d+$/u.test(undici));
  const registryKeys = [nodeKey, `undici-types@${undici}`, `es-module-lexer@${lexer}`];
  const localArchives = { ...extraArchives, "@extension-foundation/node-artifact": archive };
  await writeFile(join(directory, "package.json"), JSON.stringify({
    name: "independent-artifact-consumer", private: true, type: "module",
    dependencies: Object.fromEntries(Object.entries(localArchives).map(([name, path]) => [name, `file:${path}`])),
    // Pin the reviewed transitive type dependency instead of resolving its range afresh.
    devDependencies: { "@types/node": typesVersion, "undici-types": undici },
  }, null, 2));
  await mkdir(cacheDirectory);
  assert.deepEqual(await readdir(cacheDirectory), [], "The consumer must start without registry metadata");
  const common = ["--cache-dir", cacheDirectory, "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  await pnpm(["install", "--lockfile-only", ...common], directory);
  const lock = fields(parse(await readFile(join(directory, "pnpm-lock.yaml"), "utf8")));
  const packages = fields(lock.get("packages"));
  const snapshots = fields(lock.get("snapshots"));
  const localKeys: string[] = [];
  for (const [name, path] of Object.entries(localArchives)) {
    const keys = [...packages.keys()].filter(key => key.startsWith(`${name}@file:`));
    assert.equal(keys.length, 1, `Exactly one tested local archive: ${name}`);
    const key = keys[0]!;
    localKeys.push(key);
    assert.equal(fields(fields(packages.get(key)).get("resolution")).get("integrity"),
      `sha512-${createHash("sha512").update(await readFile(path)).digest("base64")}`);
    assert.deepEqual(snapshots.get(key), name === "@extension-foundation/node-artifact" ? { dependencies: { "es-module-lexer": lexer } } : {});
  }
  assert.deepEqual([...packages.keys()].sort(), [...registryKeys, ...localKeys].sort());
  assert.deepEqual([...snapshots.keys()].sort(), [...registryKeys, ...localKeys].sort());
  for (const key of registryKeys) {
    const actual = fields(fields(packages.get(key)).get("resolution"));
    const expected = fields(fields(approvedPackages.get(key)).get("resolution"));
    assert.equal(typeof expected.get("integrity"), "string");
    assert.equal(actual.get("integrity"), expected.get("integrity"), `Unreviewed registry integrity: ${key}`);
    assert.deepEqual(snapshots.get(key), approvedSnapshots.get(key), `Unreviewed dependency graph: ${key}`);
  }
  await pnpm(["install", "--frozen-lockfile", "--offline", ...common], directory);
}
