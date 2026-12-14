import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { releaseOwnedErrors, releaseOwnedErrorsForRevisions } from "../architecture/checks/release-owned-files.ts";
import { releaseDecision, type PackageRegistryState } from "../architecture/tooling/npm-release/release-decision.ts";

test("released API baselines and changelogs change only with their package version", () => {
  const released = new Set(["core"]);
  const errors = (status: string, path: string) => releaseOwnedErrors([{ status, path }], name => released.has(name));
  assert.deepEqual(errors("M", "architecture/public-api/core.json"), []);
  assert.deepEqual(errors("A", "packages/core/CHANGELOG.md"), []);
  assert.deepEqual(errors("M", "packages/catalog/src/features/catalog-resolution/index.ts"), []);
  assert.deepEqual(errors("M", "architecture/public-api/catalog.json"),
    ["architecture/public-api/catalog.json: changes only in a release with a new packages/catalog/package.json version"]);
  assert.deepEqual(errors("M", "packages/node-catalog/CHANGELOG.md"),
    ["packages/node-catalog/CHANGELOG.md: changes only in a release with a new packages/node-catalog/package.json version"]);
  assert.deepEqual(errors("D", "architecture/public-api/core.json"),
    ["architecture/public-api/core.json: a release-owned file cannot be deleted"]);
});


test("release version guard fails closed on real Git commit and manifest failures", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-release-guard-"));
  const executor = createProcessExecutor(createNodeProcessAdapter());
  const git = async (...args: string[]): Promise<string> => {
    const result = await executor.run({ command: "git", args, cwd: root, timeoutMs: 30_000,
      strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
    assert.equal(result.exitCode, 0, result.stderr); assert.equal(result.signal, null);
    return result.stdout.trim();
  };
  const manifest = join(root, "packages/core/package.json");
  const baseline = join(root, "architecture/public-api/core.json");
  const putVersion = (version: string) => writeFile(manifest, JSON.stringify({ name: "@extension-foundation/core", version }) + "\n");
  const commit = async (label: string) => {
    await git("add", "-A");
    await git("-c", "user.name=Release guard test", "-c", "user.email=release-guard@example.invalid",
      "-c", "commit.gpgsign=false", "commit", "--no-verify", "-m", label);
    return git("rev-parse", "HEAD");
  };
  try {
    await git("init", "--initial-branch=main");
    await writeFile(join(root, "README.md"), "initial\n");
    const empty = await commit("initial without package");
    await mkdir(join(root, "packages/core"), { recursive: true });
    await mkdir(join(root, "architecture/public-api"), { recursive: true });
    await putVersion("0.0.0"); await writeFile(baseline, "initial API\n");
    const initial = await commit("create package");
    assert.deepEqual(await releaseOwnedErrorsForRevisions(root, empty, initial), []);
    await writeFile(baseline, "unversioned API\n");
    const same = await commit("edit without version change");
    assert.equal((await releaseOwnedErrorsForRevisions(root, initial, same)).length, 1);
    await putVersion("0.1.0"); await writeFile(baseline, "released API\n");
    const valid = await commit("valid version change");
    assert.deepEqual(await releaseOwnedErrorsForRevisions(root, same, valid), []);
    await assert.rejects(releaseOwnedErrorsForRevisions(root, "f".repeat(40), valid), /git command failed/u);
    await writeFile(manifest, "{invalid\n"); await writeFile(baseline, "bad JSON API\n");
    const malformed = await commit("malformed manifest");
    await assert.rejects(releaseOwnedErrorsForRevisions(root, valid, malformed));
    await putVersion("0.2.0"); await writeFile(baseline, "next valid API\n");
    const recovered = await commit("repair manifest");
    await assert.rejects(releaseOwnedErrorsForRevisions(root, malformed, recovered));
    await writeFile(manifest, "{}\n"); await writeFile(baseline, "no version API\n");
    const missing = await commit("missing version");
    await assert.rejects(releaseOwnedErrorsForRevisions(root, recovered, missing), /invalid manifest version/u);
    await writeFile(manifest, '{"version":"0.3.0","version":"0.4.0"}\n'); await writeFile(baseline, "duplicate version API\n");
    const duplicate = await commit("duplicate version");
    await assert.rejects(releaseOwnedErrorsForRevisions(root, recovered, duplicate));
    await rm(manifest); await writeFile(baseline, "deleted manifest API\n");
    const deleted = await commit("delete required manifest");
    await assert.rejects(releaseOwnedErrorsForRevisions(root, recovered, deleted), /required manifest is absent/u);
    await putVersion("0.3.0"); await rm(baseline);
    const removed = await commit("delete owned baseline");
    assert.deepEqual(await releaseOwnedErrorsForRevisions(root, recovered, removed),
      ["architecture/public-api/core.json: a release-owned file cannot be deleted"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

const state = (overrides: Partial<PackageRegistryState> = {}): PackageRegistryState => ({ name: "@extension-foundation/core",
  version: "0.2.0", integrity: "sha512-new", packageExists: true, publishedIntegrity: undefined, latest: "0.1.0", ...overrides });

test("a release run publishes only admitted bytes that npm does not hold under the same version", () => {
  const decide = (...states: PackageRegistryState[]) => {
    const { ready, registered, bootstrap, unreleased } = releaseDecision(states);
    return { ready, registered, bootstrap, unreleased };
  };
  assert.deepEqual(decide(state()), { ready: true, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state({ publishedIntegrity: "sha512-new" })), { ready: true, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state({ publishedIntegrity: "sha512-new", latest: "0.2.0" })),
    { ready: false, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state(), state({ name: "@extension-foundation/catalog", packageExists: false, latest: undefined })),
    { ready: false, registered: false, bootstrap: ["@extension-foundation/catalog"], unreleased: [] });
  assert.deepEqual(decide(state(), state({ name: "@extension-foundation/catalog", version: "0.1.0", publishedIntegrity: "sha512-old" })),
    { ready: false, registered: false, bootstrap: [], unreleased: ["@extension-foundation/catalog@0.1.0"] });
});
