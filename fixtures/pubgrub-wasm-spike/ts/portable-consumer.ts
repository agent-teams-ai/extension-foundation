import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants, copyFile, mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";

const names = ["core", "catalog"] as const;
const digest = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const versionOf = async (repository: string, name: typeof names[number]): Promise<string> => {
  const manifest = JSON.parse(await readFile(join(repository, "packages", name, "package.json"), "utf8")) as { version?: unknown };
  assert.equal(typeof manifest.version, "string");
  return manifest.version as string;
};
const archiveName = async (repository: string, name: typeof names[number]): Promise<string> =>
  "extension-foundation-" + name + "-" + await versionOf(repository, name) + ".tgz";

export interface PortableBrowserConsumer {
  readonly directory: string;
  readonly archives: readonly { readonly name: string; readonly sha256: string }[];
  readonly dispose: () => Promise<void>;
}

/** Separate cold consumer: the planner-only dependency proof stays unchanged. */
export async function preparePortableBrowserConsumer(root: string, retained: string): Promise<PortableBrowserConsumer> {
  const directory = await mkdtemp(join(tmpdir(), "ef-portable-browser-"));
  const executor = createProcessExecutor(createNodeProcessAdapter());
  const repository = resolve(root, "../..");
  try {
    const archiveDirectory = join(directory, "archives");
    await mkdir(archiveDirectory);
    const dependencies: Record<string, string> = {};
    const archives: { name: string; sha256: string }[] = [];
    for (const name of names) {
      const packed = await executor.run({ command: "pnpm", args: ["pack", "--pack-destination", archiveDirectory],
        cwd: join(repository, "packages", name), timeoutMs: 120_000, strictUtf8: true });
      assert.equal(packed.exitCode, 0, "portable-browser-package-pack-failed:" + name);
      assert.equal(packed.signal, null);
      const filename = await archiveName(repository, name);
      const path = join(archiveDirectory, filename);
      const bytes = await readFile(path);
      archives.push({ name: filename, sha256: digest(bytes) });
      dependencies["@extension-foundation/" + name] = "file:" + path;
      // The package producer has already qualified these same archives in Node.
      // A standalone full browser run has no retained Node producer directory.
      if ((await readdir(retained)).includes(filename)) {
        assert.deepEqual(bytes, await readFile(join(retained, filename)), "Browser must consume the same retained Node archive:" + name);
      } else {
        await copyFile(path, join(retained, filename), constants.COPYFILE_EXCL);
      }
    }
    await writeFile(join(directory, "package.json"), JSON.stringify({ name: "independent-portable-browser-consumer", private: true,
      type: "module", dependencies }, null, 2) + "\n");
    const cache = join(directory, "npm-cache");
    await mkdir(cache);
    const flags = ["--ignore-scripts", "--no-audit", "--no-fund", "--offline", "--cache", cache];
    const metadata = await executor.run({ command: "npm", args: ["install", "--package-lock-only", ...flags],
      cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(metadata.exitCode, 0, "portable-browser-cold-metadata-failed");
    assert.equal(metadata.signal, null);
    const lock = JSON.parse(await readFile(join(directory, "package-lock.json"), "utf8")) as {
      lockfileVersion: number; packages: Record<string, { integrity?: string; dependencies?: unknown; name?: string; version?: string }>;
    };
    assert.equal(lock.lockfileVersion, 3);
    assert.deepEqual(Object.keys(lock.packages).sort(), ["", ...names.map(name => "node_modules/@extension-foundation/" + name)].sort());
    for (const name of names) {
      const entry = lock.packages["node_modules/@extension-foundation/" + name];
      assert.ok(entry);
      assert.equal(entry.version, await versionOf(repository, name));
      assert.equal(entry.integrity, "sha512-" + createHash("sha512").update(await readFile(join(archiveDirectory,
        await archiveName(repository, name)))).digest("base64"));
      for (const edge of ["dependencies", "optionalDependencies", "peerDependencies"]) {
        assert.equal((entry as Record<string, unknown>)[edge], undefined, "Portable archive must have no implementation dependency");
      }
    }
    const installed = await executor.run({ command: "npm", args: ["ci", ...flags], cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(installed.exitCode, 0, "portable-browser-cold-install-failed");
    assert.equal(installed.signal, null);
    assert.deepEqual((await readdir(join(directory, "node_modules"))).filter(name => !name.startsWith(".")), ["@extension-foundation"]);
    assert.deepEqual((await readdir(join(directory, "node_modules/@extension-foundation"))).sort(), [...names].sort());
    await writeFile(join(directory, "contract.ts"), [
      'import { matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";',
      'import { assertCatalogCandidateCaptures, parseCatalogSnapshot, createCatalogRouter, resolveCatalogCandidates, resolveCatalogRelease, type CatalogRoutes } from "@extension-foundation/catalog";',
      'export const match = matchPointContributions; export const parse = parseCatalogSnapshot;',
      'export const route = (routes: CatalogRoutes) => createCatalogRouter(routes); export const lookup = resolveCatalogRelease;',
      'export const candidates = resolveCatalogCandidates; export const compareCaptures = assertCatalogCandidateCaptures;',
      'export type Point = OwnerExtensionPoint<{ readonly text: string }>;',
      '// @ts-expect-error Implementation paths remain private.',
      'import { isIdentity } from "@extension-foundation/catalog/dist/features/catalog-resolution/contracts.js";',
      "",
    ].join("\n"));
    await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true,
      module: "NodeNext", moduleResolution: "NodeNext", target: "ES2024", lib: ["ES2024"], types: [], skipLibCheck: false }, files: ["contract.ts"] }) + "\n");
    const declarations = await executor.run({ command: process.execPath,
      args: [join(root, "node_modules/typescript/bin/tsc"), "--project", join(directory, "tsconfig.json"), "--listFiles"],
      cwd: directory, timeoutMs: 60_000, strictUtf8: true });
    assert.equal(declarations.exitCode, 0, "portable-browser-installed-declarations-failed");
    assert.equal(declarations.signal, null);
    const files = declarations.stdout.trim().split(/\r?\n/u);
    for (const name of names) {
      assert.ok(files.some(path => path.includes("@extension-foundation/" + name + "/dist/index.d.ts")));
      const entry = await realpath(join(directory, "node_modules/@extension-foundation", name, "dist/index.js"));
      assert.ok(entry.startsWith(directory + sep), "Consumer cannot resolve workspace sources");
    }
    assert.ok(files.every(path => !path.includes("@types/node") && !path.includes("/packages/") && !path.includes("tuf-js")));
    return { directory, archives, dispose: () => rm(directory, { recursive: true, force: true }) };
  } catch (cause) {
    await rm(directory, { recursive: true, force: true });
    throw cause;
  }
}
