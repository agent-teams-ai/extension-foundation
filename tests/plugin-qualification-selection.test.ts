import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import type { InputLeaf } from "@agent-teams/ci-input-proof";
import { selectProfiles, type Selections } from "../architecture/checks/plugin-qualification/selection.ts";
import { assertTrustedSource, selectRepository } from "../architecture/checks/plugin-qualification/select.ts";

const native = "fixtures/extism-native-profile/src/lib.rs";
const registry = "tests/qualification/artifact/ghcr-registry.ts";
const desktop = "tests/qualification/artifact/electron-host.ts";
const common = "tests/fixtures/packaged-artifact/consumer.ts";
const control = "architecture/checks/plugin-qualification/input-map.ts";
const leaf = (path: string, content = "1".repeat(40)): InputLeaf =>
  ({ path, content, type: "file", mode: "100644", membership: "closed" });
const initial = [
  leaf("package.json"), leaf("pnpm-lock.yaml"), leaf("README.md"),
  leaf(native), leaf(registry), leaf(desktop), leaf(common), leaf(control), leaf("unknown.txt"),
  ...["artifact-publication", "registry-fixture", "registry-https", "registry-tls"]
    .map(name => leaf("tests/qualification/artifact/" + name + ".ts")),
];
const changed = (path: string): InputLeaf[] =>
  initial.map(input => input.path === path ? { ...input, content: "2".repeat(40) } : input);
function flags(selection: Selections) {
  return [selection.native.selected, selection.registry.selected, selection.desktop.selected];
}

test("shared input proof selects exact native, registry and Desktop boundaries", () => {
  assert.deepEqual(flags(selectProfiles(initial, changed(native))), [true, false, false]);
  assert.deepEqual(flags(selectProfiles(initial, changed(registry))), [false, true, false]);
  assert.deepEqual(flags(selectProfiles(initial, changed(desktop))), [false, false, true]);
  for (const name of ["artifact-publication", "registry-fixture", "registry-https", "registry-tls"]) {
    assert.deepEqual(flags(selectProfiles(initial, changed("tests/qualification/artifact/" + name + ".ts"))),
      [false, true, true], "Desktop retains its actual OCI publisher dependency");
  }
  for (const path of ["package.json", "pnpm-lock.yaml", common, control, "unknown.txt"]) {
    assert.deepEqual(flags(selectProfiles(initial, changed(path))), [true, true, true], path);
  }
  const docs = selectProfiles(initial, changed("README.md"));
  assert.deepEqual(flags(docs), [false, false, false]);
  assert.equal(docs.native.reason, "not-affected");
});

test("same-content renames, additions, deletions, chmod and unsupported trees select all", () => {
  const withoutDocs = initial.filter(input => input.path !== "README.md");
  const renamed = initial.map(input => input.path === "README.md" ? { ...input, path: "docs/README.md" } : input);
  const executable = initial.map(input => input.path === "README.md" ? leaf(input.path) : input);
  const index = executable.findIndex(input => input.path === "README.md");
  executable[index] = { path: "README.md", content: "1".repeat(40), membership: "closed", type: "file", mode: "100755" };
  const link: InputLeaf = { path: "README.md", content: "1".repeat(40), membership: "closed", type: "symlink", mode: "120000" };
  for (const after of [withoutDocs, renamed, [...initial, leaf("docs/research/added.md")], executable,
    initial.map(input => input.path === "README.md" ? link : input)]) {
    assert.deepEqual(flags(selectProfiles(initial, after)), [true, true, true]);
  }
  assert.deepEqual(flags(selectProfiles([], [])), [true, true, true]);
});

function git(repository: string, ...args: string[]): string {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(repository, ".git", "no-global-config"),
    GIT_AUTHOR_NAME: "Qualification Fixture", GIT_COMMITTER_NAME: "Qualification Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.invalid", GIT_COMMITTER_EMAIL: "fixture@example.invalid" };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"]) delete env[key];
  return execFileSync("git", args, {
    cwd: repository, encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"],
    env,
  }).trim();
}
function put(repository: string, path: string, contents: string): void {
  mkdirSync(dirname(join(repository, path)), { recursive: true });
  writeFileSync(join(repository, path), contents);
}
function save(repository: string, message: string): string {
  git(repository, "add", "--all");
  git(repository, "commit", "-q", "-m", message);
  return git(repository, "rev-parse", "HEAD");
}
function repositoryFixture(): string {
  const repository = mkdtempSync(join(tmpdir(), "ef-plugin-inputs-"));
  git(repository, "init", "-q", "-b", "main");
  for (const input of initial) put(repository, input.path, "initial\n");
  return repository;
}

test("real Git PR scope spans every commit and uses merge base, while push uses before", () => {
  const repository = repositoryFixture();
  try {
    const base = save(repository, "base");
    git(repository, "checkout", "-q", "-b", "candidate");
    put(repository, native, "changed native\n");
    const first = save(repository, "native");
    put(repository, "README.md", "passive documentation\n");
    const head = save(repository, "documentation");
    let report = selectRepository({ repository, event: "pull_request", base, head });
    assert.equal(report.comparisonBase, base);
    assert.deepEqual(flags(report.profiles), [true, false, false], "earlier PR commit remains in scope");
    report = selectRepository({ repository, event: "push", base: first, head });
    assert.equal(report.comparisonBase, first);
    assert.deepEqual(flags(report.profiles), [false, false, false]);

    git(repository, "checkout", "-q", "main");
    put(repository, registry, "base-only registry change\n");
    const advancedBase = save(repository, "advance main");
    git(repository, "checkout", "-q", "candidate");
    report = selectRepository({ repository, event: "pull_request", base: advancedBase, head });
    assert.equal(report.comparisonBase, base);
    assert.deepEqual(flags(report.profiles), [true, false, false], "base-only changes are not PR changes");
    report = selectRepository({ repository, event: "push", base: advancedBase, head });
    assert.equal(report.comparisonBase, advancedBase);
    assert.deepEqual(flags(report.profiles), [true, true, false], "push observes the actual ref transition");

    git(repository, "merge", "--no-ff", "-m", "merge base", "main");
    const mergedHead = git(repository, "rev-parse", "HEAD");
    report = selectRepository({ repository, event: "merge_group", base: advancedBase, head: mergedHead });
    assert.equal(report.comparisonBase, advancedBase);
    assert.deepEqual(flags(report.profiles), [true, false, false]);
  } finally { rmSync(repository, { recursive: true, force: true }); }
});

test("unknown event, missing history, wrong tested HEAD and real rename cannot omit", () => {
  const repository = repositoryFixture();
  try {
    const base = save(repository, "base");
    put(repository, "README.md", "changed docs\n");
    const head = save(repository, "docs");
    for (const input of [
      { repository, event: "workflow_dispatch", base, head },
      { repository, event: "pull_request", base: "f".repeat(40), head },
      { repository, event: "push", base, head: base },
      { repository, event: "push", base: "0".repeat(40), head },
    ]) assert.deepEqual(flags(selectRepository(input).profiles), [true, true, true]);
    git(repository, "mv", "README.md", "renamed.md");
    const renamed = save(repository, "rename");
    assert.deepEqual(flags(selectRepository({ repository, event: "pull_request", base, head: renamed }).profiles),
      [true, true, true]);
  } finally { rmSync(repository, { recursive: true, force: true }); }
});

test("trusted-base source checks require exact control bytes and reject absence or local edits", () => {
  const repository = repositoryFixture();
  try {
    for (const path of [
      "architecture/checks/plugin-qualification/selection.ts",
      "architecture/checks/plugin-qualification/select.ts",
      "architecture/checks/admission-evidence/qualification-profile.ts",
      "pnpm-workspace.yaml",
    ]) put(repository, path, "trusted fixture\n");
    const base = save(repository, "trusted controls");
    assert.doesNotThrow(() => assertTrustedSource(repository, base));
    put(repository, control, "changed omission policy\n");
    assert.throws(() => assertTrustedSource(repository, base), /untrusted control file/);
    git(repository, "checkout", "--", control);
    rmSync(join(repository, control));
    assert.throws(() => assertTrustedSource(repository, base));
    assert.throws(() => assertTrustedSource(repository, "f".repeat(40)), /wrong trusted source/);
  } finally { rmSync(repository, { recursive: true, force: true }); }
});

test("the actual CLI separates protected source from feature comparison and never infers trust", () => {
  const temporary = mkdtempSync(join(tmpdir(), "ef-plugin-trust-"));
  const repository = join(temporary, "candidate");
  const trusted = join(temporary, "trusted");
  mkdirSync(repository);
  try {
    git(repository, "init", "-q", "-b", "main");
    for (const path of [
      "architecture/checks/plugin-qualification/input-map.ts",
      "architecture/checks/plugin-qualification/selection.ts",
      "architecture/checks/plugin-qualification/select.ts",
      "architecture/checks/admission-evidence/qualification-profile.ts",
      "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    ]) put(repository, path, readFileSync(new URL("../" + path, import.meta.url), "utf8"));
    put(repository, ".gitignore", "node_modules/\n");
    put(repository, "README.md", "protected initial documentation\n");
    const trustedSourceSHA = save(repository, "protected source");
    git(repository, "worktree", "add", "--quiet", "--detach", trusted, trustedSourceSHA);
    // Reuse the actual installed public SDK. No package implementation is copied
    // or replaced, and the disposable link is absent from the Git census.
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(trusted, "node_modules"), "junction");
    put(repository, "README.md", "feature before\n");
    const base = save(repository, "feature before");
    put(repository, "README.md", "feature head\n");
    const head = save(repository, "feature head");
    assert.notEqual(base, trustedSourceSHA);

    const observe = (trustedIdentity: string | undefined): unknown => {
      const env: NodeJS.ProcessEnv = { ...process.env,
        EF_PLUGIN_EVENT: "push", EF_PLUGIN_REPOSITORY: repository, EF_PLUGIN_BASE: base, EF_PLUGIN_HEAD: head,
        GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(temporary, "no-global-config") };
      for (const key of ["GITHUB_OUTPUT", "GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE",
        "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"]) delete env[key];
      if (trustedIdentity === undefined) delete env.EF_PLUGIN_TRUSTED_SHA;
      else env.EF_PLUGIN_TRUSTED_SHA = trustedIdentity;
      return JSON.parse(execFileSync(execPath, [join(trusted, "architecture/checks/plugin-qualification/select.ts")],
        { cwd: trusted, env, encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "pipe"] }));
    };
    assert.deepEqual(observe(trustedSourceSHA), {
      schemaVersion: 1, event: "push", base, head, comparisonBase: base, trustedSourceSHA,
      profiles: {
        native: { selected: false, reason: "not-affected" },
        registry: { selected: false, reason: "not-affected" },
        desktop: { selected: false, reason: "not-affected" },
      },
    });
    for (const missingOrFeatureIdentity of [undefined, base]) {
      assert.deepEqual(observe(missingOrFeatureIdentity), {
        schemaVersion: 1, event: "push", base, head, comparisonBase: null, trustedSourceSHA: null,
        profiles: {
          native: { selected: true, reason: "trusted-source-unavailable" },
          registry: { selected: true, reason: "trusted-source-unavailable" },
          desktop: { selected: true, reason: "trusted-source-unavailable" },
        },
      });
    }
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});
