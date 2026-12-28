import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import type { InputLeaf } from "@agent-teams/ci-input-proof";
import { createProcessExecutor, PROCESS_CAPTURE_LIMIT_BYTES } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { selectProfiles, type Selections } from "../architecture/checks/plugin-qualification/selection.ts";
import { assertTrustedSource, selectRepository } from "../architecture/checks/plugin-qualification/select.ts";

const processExecutor = createProcessExecutor(createNodeProcessAdapter());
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

test("Notes inputs select only the notes profile, while core and unknown inputs still select all", () => {
  const all = (selection: Selections) => [...flags(selection), selection.notes.selected];
  const select = (path: string) => selectProfiles([...initial, leaf(path)], [...initial, leaf(path, "2".repeat(40))]);
  for (const path of ["fixtures/notes/src/main.ts", "fixtures/notes-contract/src/index.ts",
    "fixtures/plugins/acme-projects/plugin.ts", "packages/host/src/index.ts", "packages/kit/package.json"]) {
    assert.deepEqual(all(select(path)), [false, false, false, true], path);
  }
  for (const path of ["packages/core/src/index.ts", "packages/unknown/x.ts", "fixtures/notes-other/x.ts",
    "patches/@mikro-orm__core@7.2.14.patch"]) {
    assert.deepEqual(all(select(path)), [true, true, true, true], path);
  }
});

test("Harbor configuration changes select registry, and its new test fails closed to all profiles", () => {
  for (const path of ["tests/qualification/artifact/harbor-install.ts",
    "tests/qualification/artifact/harbor-configuration.ts"]) {
    const before = [...initial, leaf(path)];
    const after = before.map(value => value.path === path ? leaf(path, "2".repeat(40)) : value);
    assert.deepEqual(flags(selectProfiles(before, after)), [false, true, false], path);
  }
  const path = "tests/qualification/harbor-configuration.test.ts";
  assert.deepEqual(flags(selectProfiles([...initial, leaf(path)], [...initial, leaf(path, "2".repeat(40))])),
    [true, true, true]);
});

test("TEST filesystem recovery sources select every profile", () => {
  for (const path of ["fixtures/composed-review-consumer/qualification/title-removal-crash-worker.ts",
    "fixtures/composed-review-consumer/qualification/title-removal-stage.test.ts",
    "fixtures/composed-review-consumer/qualification/title-installation-removal.ts"]) {
    const before = [...initial, leaf(path)];
    const after = before.map(value => value.path === path ? leaf(path, "2".repeat(40)) : value);
    assert.deepEqual(flags(selectProfiles(before, after)), [true, true, true], path);
  }
});

test("maintained title TEST carrier, adapter, author input and chain select native only", () => {
  for (const path of [
    "fixtures/extism-title-profile/src/runtime.rs", "fixtures/extism-title-profile/Cargo.lock",
    "fixtures/extism-title-profile/Dockerfile", "fixtures/extism-title-profile/README.md",
    "tests/qualification/title-runtime.ts", "tests/qualification/artifact/title-authoring-cli.ts",
    "tests/qualification/artifact/title-runtime-memory-evidence.ts",
    "tests/qualification/artifact/title-authoring-qualification.ts", "tests/qualification/artifact/authoring-actions.ts",
    "tests/qualification/artifact/authoring-actions.test.ts", "tests/qualification/artifact/chain-wasm-qualification.ts",
    "tests/fixtures/packaged-artifact/title-rule-wasm-source.ts", "tests/fixtures/packaged-artifact/title-rule-contract.ts",
    "tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts", "tests/fixtures/packaged-artifact/title-author-starter.wat",
    "tests/fixtures/packaged-artifact/title-chain-inputs.ts", "tests/fixtures/packaged-artifact/title-authoring-session.ts",
    "fixtures/composed-review-consumer/chain-wasm-source.ts", "fixtures/composed-review-consumer/chain-wasm-composition.ts",
    "fixtures/composed-review-consumer/chain-wasm-conformance.ts", "fixtures/composed-review-consumer/chain-wasm-consumer.ts",
    "fixtures/composed-review-consumer/qualification/title-chain-consumer.ts",
  ]) {
    const before = [...initial, leaf(path)];
    const after = before.map(value => value.path === path ? leaf(path, "2".repeat(40)) : value);
    assert.deepEqual(flags(selectProfiles(before, after)), [true, false, false], path);
  }
  const unknown = "tests/fixtures/packaged-artifact/title-unclassified.ts";
  assert.deepEqual(flags(selectProfiles([...initial, leaf(unknown)], [...initial, leaf(unknown, "2".repeat(40))])),
    [true, true, true], "Similar names do not bypass the conservative fallback");
});

for (const path of [
  "tests/title-host-policy.test.ts",
  "tests/title-runtime-memory-evidence.test.ts",
  "tests/qualification/artifact/title-provider-removal.ts",
  "fixtures/composed-review-consumer/qualification/title-provider-removal.ts",
  "fixtures/composed-review-consumer/qualification/title-provider-removal-composition.ts",
  "fixtures/composed-review-consumer/chain-review-controls.ts",
]) {
  test("newly classified Title input selects native only: " + path, () => {
    const before = [...initial, leaf(path)];
    const after = before.map(value => value.path === path ? leaf(path, "2".repeat(40)) : value);
    assert.deepEqual(flags(selectProfiles(before, after)), [true, false, false]);
    const neighbor = path.replace(/\.ts$/u, ".unclassified.ts");
    assert.deepEqual(flags(selectProfiles([...initial, leaf(neighbor)], [...initial, leaf(neighbor, "2".repeat(40))])),
      [true, true, true], "Similar unclassified paths must preserve the conservative fallback");
  });
}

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

async function git(repository: string, ...args: string[]): Promise<string> {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(repository, ".git", "no-global-config"),
    GIT_AUTHOR_NAME: "Qualification Fixture", GIT_COMMITTER_NAME: "Qualification Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.invalid", GIT_COMMITTER_EMAIL: "fixture@example.invalid" };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"]) delete env[key];
  const result = await processExecutor.run({
    command: "git", args, cwd: repository, timeoutMs: 10_000, strictUtf8: true,
    maxCaptureBytesTotal: PROCESS_CAPTURE_LIMIT_BYTES,
    environment: Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
  });
  assert.equal(result.exitCode, 0, "fixture Git command failed");
  assert.equal(result.signal, null);
  return result.stdout.trim();
}
function put(repository: string, path: string, contents: string): void {
  mkdirSync(dirname(join(repository, path)), { recursive: true });
  writeFileSync(join(repository, path), contents);
}
async function save(repository: string, message: string): Promise<string> {
  await git(repository, "add", "--all");
  await git(repository, "commit", "-q", "-m", message);
  return git(repository, "rev-parse", "HEAD");
}
async function repositoryFixture(): Promise<string> {
  const repository = mkdtempSync(join(tmpdir(), "ef-plugin-inputs-"));
  await git(repository, "init", "-q", "-b", "main");
  for (const input of initial) put(repository, input.path, "initial\n");
  return repository;
}

test("real Git PR scope spans every commit and uses merge base, while push uses before", async context => {
  const repository = await repositoryFixture();
  const alias = repository + "-alias";
  try {
    const base = await save(repository, "base");
    await git(repository, "checkout", "-q", "-b", "candidate");
    put(repository, native, "changed native\n");
    const first = await save(repository, "native");
    put(repository, "README.md", "passive documentation\n");
    const head = await save(repository, "documentation");
    const gitRoot = await git(repository, "rev-parse", "--show-toplevel");
    const nodeRoot = realpathSync(repository);
    const expectedDirectory = statSync(nodeRoot, { bigint: true });
    const actualDirectory = statSync(gitRoot, { bigint: true });
    context.diagnostic(JSON.stringify({ checkoutRootSpellingMatches: realpathSync(gitRoot) === nodeRoot,
      checkoutDirectoryIdentityMatches: expectedDirectory.dev === actualDirectory.dev && expectedDirectory.ino === actualDirectory.ino }));
    let report = await selectRepository({ repository, event: "pull_request", base, head });
    assert.equal(report.comparisonBase, base);
    assert.deepEqual(flags(report.profiles), [true, false, false], "earlier PR commit remains in scope");
    symlinkSync(repository, alias, "junction");
    const linked = await selectRepository({ repository: alias, event: "pull_request", base, head });
    assert.equal(linked.comparisonBase, base);
    assert.deepEqual(flags(linked.profiles), [true, false, false], "the same directory through an alias retains the full PR scope");
    report = await selectRepository({ repository, event: "push", base: first, head });
    assert.equal(report.comparisonBase, first);
    assert.deepEqual(flags(report.profiles), [false, false, false]);

    await git(repository, "checkout", "-q", "main");
    put(repository, registry, "base-only registry change\n");
    const advancedBase = await save(repository, "advance main");
    await git(repository, "checkout", "-q", "candidate");
    report = await selectRepository({ repository, event: "pull_request", base: advancedBase, head });
    assert.equal(report.comparisonBase, base);
    assert.deepEqual(flags(report.profiles), [true, false, false], "base-only changes are not PR changes");
    report = await selectRepository({ repository, event: "push", base: advancedBase, head });
    assert.equal(report.comparisonBase, advancedBase);
    assert.deepEqual(flags(report.profiles), [true, true, false], "push observes the actual ref transition");

    await git(repository, "merge", "--no-ff", "-m", "merge base", "main");
    const mergedHead = await git(repository, "rev-parse", "HEAD");
    report = await selectRepository({ repository, event: "merge_group", base: advancedBase, head: mergedHead });
    assert.equal(report.comparisonBase, advancedBase);
    assert.deepEqual(flags(report.profiles), [true, false, false]);
  } finally {
    rmSync(alias, { recursive: true, force: true });
    rmSync(repository, { recursive: true, force: true });
  }
});

test("unknown event, missing history, wrong tested HEAD and real rename cannot omit", async () => {
  const repository = await repositoryFixture();
  try {
    const base = await save(repository, "base");
    put(repository, "README.md", "changed docs\n");
    const head = await save(repository, "docs");
    for (const input of [
      { repository, event: "pull_request", base: "f".repeat(40), head },
      { repository, event: "push", base, head: base },
      { repository: join(repository, "tests"), event: "push", base, head },
      { repository, event: "push", base: "0".repeat(40), head },
    ]) assert.deepEqual(flags((await selectRepository(input)).profiles), [true, true, true]);
    await git(repository, "mv", "README.md", "renamed.md");
    const renamed = await save(repository, "rename");
    assert.deepEqual(flags((await selectRepository({ repository, event: "pull_request", base, head: renamed })).profiles),
      [true, true, true]);
  } finally { rmSync(repository, { recursive: true, force: true }); }
});

test("trusted-base source checks require exact control bytes and reject absence or local edits", async () => {
  const repository = await repositoryFixture();
  try {
    for (const path of [
      "architecture/checks/plugin-qualification/selection.ts",
      "architecture/checks/plugin-qualification/select.ts",
      "architecture/checks/plugin-qualification/qualification-profile.ts",
      "pnpm-workspace.yaml",
    ]) put(repository, path, "trusted fixture\n");
    const base = await save(repository, "trusted controls");
    await assert.doesNotReject(() => assertTrustedSource(repository, base));
    put(repository, control, "changed omission policy\n");
    await assert.rejects(() => assertTrustedSource(repository, base), /untrusted control file/);
    await git(repository, "checkout", "--", control);
    rmSync(join(repository, control));
    await assert.rejects(() => assertTrustedSource(repository, base));
    await git(repository, "checkout", "--", control);
    put(repository, control, "\uFEFFtrusted fixture\n");
    const bomBase = await save(repository, "exact BOM bytes");
    await assert.doesNotReject(() => assertTrustedSource(repository, bomBase));
    put(repository, control, "trusted fixture\n");
    await assert.rejects(() => assertTrustedSource(repository, bomBase), /untrusted control file/);
    await assert.rejects(() => assertTrustedSource(repository, "f".repeat(40)), /wrong trusted source/);
  } finally { rmSync(repository, { recursive: true, force: true }); }
});

test("the actual CLI separates protected source from feature comparison and never infers trust", async () => {
  const temporary = mkdtempSync(join(tmpdir(), "ef-plugin-trust-"));
  const repository = join(temporary, "candidate");
  const trusted = join(temporary, "trusted");
  const trustedAlias = join(temporary, "trusted-alias");
  mkdirSync(repository);
  try {
    await git(repository, "init", "-q", "-b", "main");
    for (const path of [
      "architecture/checks/plugin-qualification/input-map.ts",
      "architecture/checks/plugin-qualification/selection.ts",
      "architecture/checks/plugin-qualification/select.ts",
      "architecture/checks/plugin-qualification/qualification-profile.ts",
      "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    ]) put(repository, path, readFileSync(new URL("../" + path, import.meta.url), "utf8"));
    put(repository, ".gitignore", "node_modules/\n");
    put(repository, "README.md", "protected initial documentation\n");
    const trustedSourceSHA = await save(repository, "protected source");
    await git(repository, "worktree", "add", "--quiet", "--detach", trusted, trustedSourceSHA);
    // Reuse the actual installed public SDK. No package implementation is copied
    // or replaced, and the disposable links are absent from the Git census.
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(trusted, "node_modules"), "junction");
    symlinkSync(trusted, trustedAlias, "junction");
    put(repository, "README.md", "feature before\n");
    const base = await save(repository, "feature before");
    put(repository, "README.md", "feature head\n");
    const head = await save(repository, "feature head");
    assert.notEqual(base, trustedSourceSHA);

    const environment = (trustedIdentity: string | undefined): Readonly<Record<string, string>> => {
      const env: NodeJS.ProcessEnv = { ...process.env,
        EF_PLUGIN_EVENT: "push", EF_PLUGIN_REPOSITORY: repository, EF_PLUGIN_BASE: base, EF_PLUGIN_HEAD: head,
        GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(temporary, "no-global-config") };
      for (const key of ["EF_PLUGIN_MODE", "GITHUB_OUTPUT", "GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE",
        "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"]) delete env[key];
      if (trustedIdentity === undefined) delete env.EF_PLUGIN_TRUSTED_SHA;
      else env.EF_PLUGIN_TRUSTED_SHA = trustedIdentity;
      return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined));
    };
    const observe = async (trustedIdentity: string | undefined, launchRoot = trusted): Promise<unknown> => {
      const result = await processExecutor.run({
        command: execPath, args: [join(launchRoot, "architecture/checks/plugin-qualification/select.ts")],
        cwd: trusted, timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: PROCESS_CAPTURE_LIMIT_BYTES,
        environment: environment(trustedIdentity),
      });
      assert.equal(result.exitCode, 0, "selector CLI failed");
      assert.equal(result.signal, null);
      assert.notEqual(result.stdout.trim(), "", "selector CLI emitted no report");
      return JSON.parse(result.stdout);
    };
    const expected = {
      schemaVersion: 1, event: "push", base, head, comparisonBase: base, trustedSourceSHA,
      profiles: {
        native: { selected: false, reason: "not-affected" },
        registry: { selected: false, reason: "not-affected" },
        desktop: { selected: false, reason: "not-affected" },
        notes: { selected: false, reason: "not-affected" },
      },
    };
    assert.deepEqual(await observe(trustedSourceSHA), expected);
    assert.deepEqual(await observe(trustedSourceSHA, trustedAlias), expected,
      "a directory alias must still execute the actual CLI entry point");
    for (const missingOrFeatureIdentity of [undefined, base]) {
      assert.deepEqual(await observe(missingOrFeatureIdentity), {
        schemaVersion: 1, event: "push", base, head, comparisonBase: null, trustedSourceSHA: null,
        profiles: {
          native: { selected: true, reason: "trusted-source-unavailable" },
          registry: { selected: true, reason: "trusted-source-unavailable" },
          desktop: { selected: true, reason: "trusted-source-unavailable" },
          notes: { selected: true, reason: "trusted-source-unavailable" },
        },
      });
    }

    let explicitAttempt = 0;
    const explicit = (mode: string | undefined, identity = trustedSourceSHA, event = "workflow_dispatch", testedHead = head, comparisonBase = trustedSourceSHA, launchRoot = trusted) => {
      const output = join(temporary, "explicit-output-" + explicitAttempt++);
      return { output, run: processExecutor.run({
        command: execPath, args: [join(launchRoot, "architecture/checks/plugin-qualification/select.ts")],
        cwd: trusted, timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: PROCESS_CAPTURE_LIMIT_BYTES,
        environment: { ...environment(identity), ...(mode === undefined ? {} : { EF_PLUGIN_MODE: mode }),
          EF_PLUGIN_EVENT: event, EF_PLUGIN_BASE: comparisonBase, EF_PLUGIN_HEAD: testedHead, GITHUB_OUTPUT: output },
      }) };
    };
    const accepted = explicit("notes-desktop");
    const selected = await accepted.run;
    assert.equal(selected.exitCode, 0);
    assert.deepEqual(JSON.parse(selected.stdout), { ...expected, base: trustedSourceSHA, comparisonBase: trustedSourceSHA, event: "workflow_dispatch", mode: "notes-desktop",
      profiles: {
        native: { selected: false, reason: "explicit:notes-desktop" },
        registry: { selected: false, reason: "explicit:notes-desktop" },
        desktop: { selected: true, reason: "explicit:notes-desktop" },
        notes: { selected: true, reason: "explicit:notes-desktop" },
      },
    });
    assert.match(readFileSync(accepted.output, "utf8"), /^mode=notes-desktop$/m);
    for (const control of [
      { start: () => explicit(undefined), reason: /missing explicit qualification mode/ },
      { start: () => explicit("unknown"), reason: /unsupported explicit qualification mode or event/ },
      { start: () => explicit(""), reason: /unsupported explicit qualification mode or event/ },
      { start: () => explicit("notes-desktop", trustedSourceSHA, "push"), reason: /unsupported explicit qualification mode or event/ },
      { start: () => explicit("notes-desktop", base), reason: /wrong trusted source/ },
      { start: () => explicit("notes-desktop", trustedSourceSHA, "workflow_dispatch", head, base), reason: /explicit base must equal trusted source/ },
      { start: () => explicit("notes-desktop", trustedSourceSHA, "workflow_dispatch", base), reason: /wrong candidate checkout/ },
    ]) {
      const rejected = control.start();
      const outcome = await rejected.run;
      assert.notEqual(outcome.exitCode, 0);
      assert.match(outcome.stderr, control.reason);
      assert.equal(outcome.stdout, "", "explicit refusal must not emit an all-profiles fallback");
      assert.equal(existsSync(rejected.output), false, "refusal must not publish runnable profile outputs");
    }
    // The protected main advances independently of the tested branch. Manual
    // comparison must use that exact pin, never their older merge base.
    await git(repository, "checkout", "-q", "-b", "advanced-main", trustedSourceSHA);
    put(repository, "README.md", "independent protected main\n");
    const advanced = await save(repository, "advance protected main");
    await git(repository, "checkout", "-q", "--detach", head);
    const advancedTrusted = join(temporary, "advanced-trusted");
    await git(repository, "worktree", "add", "--quiet", "--detach", advancedTrusted, advanced);
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(advancedTrusted, "node_modules"), "junction");
    const divergent = await explicit("notes-desktop", advanced, "workflow_dispatch", head, advanced, advancedTrusted).run;
    assert.equal(divergent.exitCode, 0);
    assert.deepEqual(JSON.parse(divergent.stdout), { ...JSON.parse(selected.stdout),
      base: advanced, comparisonBase: advanced, trustedSourceSHA: advanced,
    });

    const importOutput = join(temporary, "import-output");
    const imported = await processExecutor.run({
      command: execPath,
      args: ["--input-type=module", "--eval", "await import(process.argv[1]);",
        pathToFileURL(join(trustedAlias, "architecture/checks/plugin-qualification/select.ts")).href],
      cwd: trusted, timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: PROCESS_CAPTURE_LIMIT_BYTES,
      environment: { ...environment(trustedSourceSHA), GITHUB_OUTPUT: importOutput },
    });
    assert.equal(imported.exitCode, 0, "selector import failed");
    assert.equal(imported.signal, null);
    assert.equal(imported.stdout, "", "importing the selector must not emit a selection report");
    assert.equal(existsSync(importOutput), false, "importing the selector must not create workflow outputs");
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});
