import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { parse } from "yaml";
import { qualificationRepository, releasedPackages } from "../architecture/checks/plugin-qualification/qualification-profile.ts";
import { prepareRelease, type RegistryState } from "../architecture/tooling/npm-release/prepare.ts";
import { buildManifest, compareArchives, serializeManifest } from "../architecture/tooling/npm-release/release-manifest.ts";
import { publishedPackArguments } from "../architecture/checks/plugin-qualification/core-peer.ts";

const root = new URL("../", import.meta.url);
const source = "a".repeat(40);
const executor = createProcessExecutor(createNodeProcessAdapter());
const integrity = (bytes: Uint8Array): string => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

interface Faults {
  readonly only?: readonly string[];
  readonly manifest?: (name: string, manifest: Record<string, unknown>) => Record<string, unknown>;
}

async function temporary(context: TestContext): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "ef-release-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

/** A repository root with the real catalogs and one shared package version. */
async function repository(work: string): Promise<string> {
  const fake = join(work, "root");
  await mkdir(join(fake, "architecture"), { recursive: true });
  for (const file of [".node-version", "package.json", "architecture/package-catalog.json", "architecture/package-policy-catalog.json"]) {
    await cp(new URL(file, root), join(fake, file));
  }
  for (const selected of releasedPackages(root)) {
    const manifest = JSON.parse(await readFile(new URL(`${selected.packageRoot}/package.json`, root), "utf8")) as Record<string, unknown>;
    await mkdir(join(fake, selected.packageRoot), { recursive: true });
    await writeFile(join(fake, selected.packageRoot, "package.json"), JSON.stringify({ ...manifest, version: sharedVersion }));
  }
  return fake;
}

/** One archive for each released package, with the identity of its source manifest. */
async function archives(directory: string, work: string, faults: Faults = {}): Promise<void> {
  await mkdir(directory, { recursive: true });
  for (const selected of releasedPackages(root)) {
    if (faults.only !== undefined && !faults.only.includes(selected.name)) continue;
    const sourceManifest = JSON.parse(await readFile(new URL(`${selected.packageRoot}/package.json`, root), "utf8")) as Record<string, unknown>;
    const manifest = { name: selected.name, version: sharedVersion, repository: sourceManifest["repository"] };
    const folder = join(work, selected.packageId);
    await mkdir(join(folder, "package"), { recursive: true });
    await writeFile(join(folder, "package", "package.json"),
      JSON.stringify(faults.manifest?.(selected.name, manifest) ?? manifest));
    const file = `${selected.name.slice(1).replace("/", "-")}-${sharedVersion}.tgz`;
    const packed = await executor.run({ command: "tar", args: ["-czf", join(directory, file), "package"], cwd: folder, timeoutMs: 30_000 });
    assert.equal(packed.exitCode, 0);
  }
}

const sharedVersion = "0.3.0";

/** A directory as `pack.ts` leaves it: the archives and their release.json. */
async function packed(directory: string, work: string, at = source): Promise<void> {
  await archives(directory, work);
  await writeFile(join(directory, "release.json"), serializeManifest(await buildManifest(directory, at, pathToFileURL(`${await repository(work)}/`))));
}

async function copy(from: string, to: string): Promise<void> {
  await cp(from, to, { recursive: true });
}

async function corrupt(directory: string, name: string): Promise<void> {
  const path = join(directory, name);
  const bytes = await readFile(path);
  bytes[bytes.length - 1] = bytes.at(-1)! ^ 1;
  await writeFile(path, bytes);
}

const coreFile = "extension-foundation-core-0.3.0.tgz";
const absent: RegistryState = { packageExists: true, publishedIntegrity: undefined, latest: "0.2.0" };
const everyAbsent = async (): Promise<RegistryState> => absent;

async function prepared(context: TestContext) {
  const base = await temporary(context);
  await packed(join(base, "tested"), join(base, "work"));
  await copy(join(base, "tested"), join(base, "rebuilt"));
  await mkdir(join(base, "output"));
  return { base, input: { root: pathToFileURL(`${await repository(join(base, "work"))}/`), tested: join(base, "tested"), rebuilt: join(base, "rebuilt"), recorded: join(base, "recorded"),
    output: join(base, "output"), source, eventName: "workflow_dispatch", registry: everyAbsent } };
}

test("1: equal directories have no differences", async context => {
  const { input } = await prepared(context);
  assert.deepEqual(compareArchives(input.tested, input.rebuilt), []);
});

test("2: one changed byte stops prepare and names the file", async context => {
  const { input } = await prepared(context);
  await corrupt(input.rebuilt, coreFile);
  await assert.rejects(prepareRelease(input), new RegExp(coreFile.replaceAll(".", "\\."), "u"));
});

test("3: a missing and an extra archive are named", async context => {
  const { input } = await prepared(context);
  await rm(join(input.rebuilt, coreFile));
  await writeFile(join(input.rebuilt, "extra.tgz"), "x");
  assert.deepEqual(compareArchives(input.tested, input.rebuilt), [coreFile, "extra.tgz"]);
});

test("4: a release.json of another source is refused", async context => {
  const base = await temporary(context);
  await packed(join(base, "tested"), join(base, "work"), "b".repeat(40));
  await mkdir(join(base, "output"));
  await assert.rejects(prepareRelease({ root: pathToFileURL(`${await repository(join(base, "work"))}/`), tested: join(base, "tested"), rebuilt: join(base, "tested"), recorded: join(base, "none"),
    output: join(base, "output"), source, eventName: "workflow_dispatch", registry: everyAbsent }), /source/u);
});

test("5: an extra or missing package compared with the catalog is refused", async context => {
  const base = await temporary(context);
  const fake = pathToFileURL(`${await repository(join(base, "work"))}/`);
  const names = releasedPackages(root).map(entry => entry.name);
  await archives(join(base, "missing"), join(base, "work"), { only: names.slice(1) });
  await assert.rejects(buildManifest(join(base, "missing"), source, fake), /core/u);
  await archives(join(base, "extra"), join(base, "work"));
  await writeFile(join(base, "extra", "extension-foundation-other-0.3.0.tgz"), "x");
  await assert.rejects(buildManifest(join(base, "extra"), source, fake), /extension-foundation-other/u);
});

test("6: a private package or a workspace range is refused", async context => {
  const base = await temporary(context);
  const fake = pathToFileURL(`${await repository(join(base, "work"))}/`);
  await archives(join(base, "private"), join(base, "a"), { manifest: (_, manifest) => ({ ...manifest, private: true }) });
  await assert.rejects(buildManifest(join(base, "private"), source, fake), /identity/u);
  await archives(join(base, "range"), join(base, "b"),
    { manifest: (_, manifest) => ({ ...manifest, dependencies: { typebox: "workspace:*" } }) });
  await assert.rejects(buildManifest(join(base, "range"), source, fake), /unresolved/u);
});

test("7: two published with equal bytes leave the release ready for the other three", async context => {
  const { input } = await prepared(context);
  const published = releasedPackages(root).slice(0, 2).map(entry => entry.name);
  const bytes = async (name: string) => integrity(await readFile(join(input.tested,
    `${name.slice(1).replace("/", "-")}-0.3.0.tgz`)));
  const result = await prepareRelease({ ...input, registry: async name => published.includes(name)
    ? { packageExists: true, publishedIntegrity: await bytes(name), latest: "0.2.0" } : absent });
  assert.equal(result.ready, true);
  assert.equal(result.record, true);
});

test("8: other bytes of the same version on npm fail a manual run", async context => {
  const { base, input } = await prepared(context);
  await mkdir(join(base, "second"));
  const registry = async (): Promise<RegistryState> => ({ packageExists: true, publishedIntegrity: integrity(Buffer.from("other")), latest: "0.3.0" });
  await assert.rejects(prepareRelease({ ...input, registry }), /changed without a new version/u);
  const automatic = await prepareRelease({ ...input, output: join(base, "second"), eventName: "workflow_run", registry });
  assert.equal(automatic.ready, false);
  assert.equal(automatic.record, false);
});

test("9: a retry with a release of the same source publishes its assets byte for byte", async context => {
  const { input } = await prepared(context);
  await copy(input.tested, input.recorded);
  const result = await prepareRelease(input);
  assert.equal(result.record, false);
  assert.equal(result.release, true);
  assert.deepEqual(compareArchives(input.recorded, input.output), []);
});

test("9: an asset that does not match its release.json is refused", async context => {
  const { input } = await prepared(context);
  await copy(input.tested, input.recorded);
  await corrupt(input.recorded, coreFile);
  await assert.rejects(prepareRelease(input), /sha256/u);
});

test("a release of another source finishes only when every version is published and latest", async context => {
  const { base, input } = await prepared(context);
  await packed(input.recorded, join(base, "other"), "c".repeat(40));
  await assert.rejects(prepareRelease(input), /bump the version/u);
  await mkdir(join(base, "second"));
  const done = await prepareRelease({ ...input, output: join(base, "second"),
    registry: async () => ({ packageExists: true, publishedIntegrity: integrity(Buffer.from("x")), latest: "0.3.0" }) });
  assert.deepEqual([done.ready, done.registered, done.record, done.release], [false, false, false, false]);
});

interface Job {
  readonly permissions?: Record<string, string>;
  readonly if?: string;
  readonly steps?: readonly { readonly uses?: string; readonly run?: string }[];
}

test("10: publishing rights and release rights never meet, and release jobs run no repository code", async () => {
  const { jobs } = parse(await readFile(new URL(".github/workflows/npm-release.yml", root), "utf8")) as { jobs: Record<string, Job> };
  const writing = (scope: string) => Object.keys(jobs).filter(name => jobs[name]?.permissions?.[scope] === "write").sort();
  assert.deepEqual(writing("id-token"), ["promote", "publish"]);
  assert.deepEqual(writing("contents"), ["finish", "record"]);
  for (const name of ["record", "finish"]) {
    for (const step of jobs[name]?.steps ?? []) {
      assert.doesNotMatch(step.uses ?? "", /checkout|setup-node|pnpm/u);
      assert.doesNotMatch(step.run ?? "", /\b(?:node|pnpm)\b|--clobber/u);
    }
  }
  assert.doesNotMatch(await readFile(new URL(".github/workflows/npm-release.yml", root), "utf8"), /--clobber|Releases are paused/u);
});

test("11: the published platform Host and Kit are packed and listed with the five libraries", () => {
  const ids = releasedPackages(root).map(entry => entry.packageId);
  assert.deepEqual(ids.sort(), ["extension.artifact-planner", "extension.catalog", "extension.core",
    "extension.host", "extension.kit", "extension.node-artifact", "extension.node-catalog"]);
});

test("12: release.json passes the manifest check of the shared publisher", async context => {
  const base = await temporary(context);
  await packed(join(base, "tested"), join(base, "work"));
  // Copied from agent-teams-ai/.github npm-publish.yml at ff94f77116923d7842a37a8004a5f4e31d65201e.
  const filter = `
    .schemaVersion == 1 and .repository == $repo and .source == $source and
    (.packages | type == "array" and length > 0 and length <= 50) and
    (.packages | all(
      (.name | type == "string" and test("^(@[a-z0-9][a-z0-9._-]*/)?[a-z0-9][a-z0-9._-]*$")) and
      (.version | type == "string" and test("^(0|[1-9][0-9]*)\\\\.(0|[1-9][0-9]*)\\\\.(0|[1-9][0-9]*)$")) and
      (.file | type == "string" and test("^[A-Za-z0-9][A-Za-z0-9._-]*\\\\.tgz$") and (contains("..") | not)) and
      (.sha256 | type == "string" and test("^[0-9a-f]{64}$")) and
      (.integrity | type == "string" and test("^sha512-[A-Za-z0-9+/]{86}==$")))) and
    ((.packages | map(.name) | unique | length) == (.packages | length)) and
    ((.packages | map(.file) | unique | length) == (.packages | length))`;
  const checked = await executor.run({ command: "jq", args: ["-e", "--arg", "repo", qualificationRepository, "--arg", "source", source,
    filter, join(base, "tested", "release.json")], cwd: fileURLToPath(root), timeoutMs: 30_000 });
  assert.equal(checked.exitCode, 0, checked.stderr);
});

const withPeer = (range: string): Faults => ({ manifest: (name, manifest) => name === "@extension-foundation/core"
  ? { ...manifest, peerDependencies: { react: range } } : manifest });

async function withArchives(context: TestContext, faults: Faults) {
  const base = await temporary(context);
  const at = pathToFileURL(`${await repository(join(base, "work"))}/`);
  const tested = join(base, "tested");
  await archives(tested, join(base, "packed"), faults);
  await writeFile(join(tested, "release.json"), serializeManifest(await buildManifest(tested, source, at)));
  await mkdir(join(base, "output"));
  return { root: at, tested, rebuilt: tested, recorded: join(base, "recorded"), output: join(base, "output"), source,
    eventName: "workflow_dispatch", registry: everyAbsent };
}

test("an exact react peer is packed but refused by every publish path", async context => {
  const input = await withArchives(context, withPeer("19.3.1"));
  await assert.rejects(prepareRelease(input), /react@19\.3\.1/u);
  await assert.rejects(prepareRelease({ ...input, eventName: "workflow_run" }), /react@19\.3\.1/u);
  await copy(input.tested, input.recorded);
  await assert.rejects(prepareRelease(input), /react@19\.3\.1/u);
});

test("a narrower react range and any other exact peer are refused, the accepted range is published", async context => {
  await assert.rejects(prepareRelease(await withArchives(context, withPeer("^19.3.1"))), /peer/u);
  const other: Faults = { manifest: (_, manifest) => ({ ...manifest, peerDependencies: { typebox: "1.4.12" } }) };
  await assert.rejects(prepareRelease(await withArchives(context, other)), /peer/u);
  assert.equal((await prepareRelease(await withArchives(context, withPeer(">=19.0.0 <20")))).ready, true);
});

test("packing turns the exact React peers into the range and leaves dependencies exact", async context => {
  const pnpmCli = process.env["npm_execpath"];
  assert.ok(pnpmCli && isAbsolute(pnpmCli), "Run this test through the repository's pinned pnpm");
  const directory = await temporary(context);
  for (const [name, peers] of [["core", ["react"]], ["kit", ["react", "react-dom"]]] as const) {
    const packageRoot = fileURLToPath(new URL(`../packages/${name}/`, import.meta.url));
    const run = async (command: string, args: readonly string[]) => {
      const result = await createProcessExecutor(createNodeProcessAdapter()).run({ command, args, cwd: packageRoot,
        timeoutMs: 60_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
      assert.equal(result.exitCode, 0, result.stderr);
      return result.stdout;
    };
    const target = join(directory, name);
    await run(process.execPath, [pnpmCli, "pack", "--config.ignore-scripts=true", "--pack-destination", target, ...publishedPackArguments]);
    const [archive] = await readdir(target);
    const packed = JSON.parse(await run("tar", ["-xOzf", join(target, archive!), "package/package.json"])) as
      { peerDependencies: Record<string, string>; dependencies: Record<string, string> };
    assert.deepEqual(packed.peerDependencies, Object.fromEntries(peers.map(peer => [peer, ">=19.0.0 <20"])));
    assert.equal(packed.dependencies["typebox"], "1.4.12");
  }
});

test("packages that do not share one version publish and record nothing", async context => {
  const base = await temporary(context);
  const fake = await repository(join(base, "work"));
  const manifestPath = join(fake, "packages", "catalog", "package.json");
  const catalog = JSON.parse(await readFile(manifestPath, "utf8")) as Record<string, unknown>;
  await writeFile(manifestPath, JSON.stringify({ ...catalog, version: "0.2.0" }));
  const tested = join(base, "tested");
  await archives(tested, join(base, "a"), { only: releasedPackages(root).map(entry => entry.name).filter(name => !name.endsWith("/catalog")) });
  const folder = join(base, "b", "package");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "package.json"), JSON.stringify({ name: "@extension-foundation/catalog", version: "0.2.0", repository: catalog["repository"] }));
  const made = await executor.run({ command: "tar", args: ["-czf", join(tested, "extension-foundation-catalog-0.2.0.tgz"), "package"],
    cwd: join(base, "b"), timeoutMs: 30_000 });
  assert.equal(made.exitCode, 0);
  const at = pathToFileURL(`${fake}/`);
  await writeFile(join(tested, "release.json"), serializeManifest(await buildManifest(tested, source, at)));
  await mkdir(join(base, "output"));
  const input = { root: at, tested, rebuilt: tested, recorded: join(base, "none"), output: join(base, "output"), source, registry: everyAbsent };
  const automatic = await prepareRelease({ ...input, eventName: "workflow_run" });
  assert.deepEqual([automatic.ready, automatic.registered, automatic.record, automatic.release], [false, false, false, false]);
  await assert.rejects(prepareRelease({ ...input, eventName: "workflow_dispatch" }), /share one version/u);
});
