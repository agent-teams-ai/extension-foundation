import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { promisify } from "node:util";

import {
  checkHostModules,
  checkHostBoundarySources,
  readHostProfileInput,
  validateHostConsumerProfile,
  validateHostFeatureInventory,
  validateHostCompositionInventory,
} from "../architecture/checks/host-consumer-profile.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const execute = promisify(execFile);

async function fixture(files: Readonly<Record<string, string>>, run: (directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "ext-fo-host-"));
  try {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(directory, path)), { recursive: true });
      await writeFile(join(directory, path), content);
    }
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const declaration = (moduleId: string): string =>
  `export const declaration = { moduleId: "${moduleId}", implementationId: "${moduleId}/default", owner: { authority: "${moduleId.split("/")[0]}", path: ["x"] } };\n`;

test("a foreign namespace is refused", async () => {
  await fixture({ "packages/host/src/features/x/composition/x.declaration.ts": declaration("other/x") }, async directory => {
    await assert.rejects(checkHostModules(directory), /conformance\.namespaces\.violation|namespace/u);
  });
});

test("a module file outside composition is refused", async () => {
  await fixture({ "packages/host/src/features/x/x.module.ts": "export const x = 1;\n" }, async directory => {
    await assert.rejects(checkHostModules(directory), /layout/u);
  });
});

test("an altered standard digest is refused", async () => {
  const input = await readHostProfileInput(root);
  const profile = structuredClone(input.profile);
  assert.ok(typeof profile === "object" && profile !== null && "standard" in profile);
  const standard = profile.standard;
  assert.ok(typeof standard === "object" && standard !== null && "sha256" in standard);
  standard.sha256 = "a".repeat(64);
  assert.throws(() => validateHostConsumerProfile({ ...input, profile }), /standard/u);
});

async function lintFixture(path: string, source: string): Promise<string> {
  let output = "";
  await fixture({ [path]: source }, async directory => {
    await symlink(join(root, "node_modules"), join(directory, "node_modules"), "dir");
    await writeFile(join(directory, ".oxlintrc.json"), await readFile(join(root, ".oxlintrc.json"), "utf8"));
    const toolchain = createRequire(await realpath(join(root, "node_modules/stack-toolchain/package.json")));
    const oxlint = join(dirname(toolchain.resolve("oxlint/package.json")), "bin/oxlint");
    await assert.rejects(execute(process.execPath, [oxlint, "-c", ".oxlintrc.json", "--format", "default", path], { cwd: directory }), (error: unknown) => {
      assert.ok(typeof error === "object" && error !== null && "stdout" in error && typeof error.stdout === "string");
      output = error.stdout;
      return true;
    });
  });
  return output;
}

test("lint refuses Get Modular outside composition and a method in a contract", async () => {
  assert.match(
    await lintFixture("packages/host/src/features/x/application/use.ts", `import { required } from "@get-modular/core";\nexport const value = required;\n`),
    /Get Modular is imported only in composition/u,
  );
  assert.match(
    await lintFixture("packages/host/src/features/x/contracts/port.ts", "export interface Port { read(): string }\n"),
    /method-signature-style/u,
  );
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function object(value: unknown): Record<string, unknown> {
  assert.ok(isObject(value));
  return value;
}

test("Host adoption rejects shared pin drift, evidence drift and premature completion", async context => {
  const input = await readHostProfileInput(root);
  const mutations: readonly (readonly [string, (candidate: { -readonly [K in keyof typeof input]: typeof input[K] }) => void, RegExp])[] = [
    ["both profiles follow main", candidate => {
      object(object(candidate.profile).standard).revision = "main";
      object(object(candidate.titleProfile).standard).revision = "main";
    }, /reviewed pin/u],
    ["Title retains the prior shared standard", candidate => {
      object(object(candidate.titleProfile).standard).revision = "f9b4a0e679505540c019cfe4a518c3af19698269";
    }, /Title TEST pin/u],
    ["prior claim-boundary review pin in both profiles", candidate => {
      object(object(candidate.profile).standard).revision = "f9b4a0e679505540c019cfe4a518c3af19698269";
      object(object(candidate.titleProfile).standard).revision = "f9b4a0e679505540c019cfe4a518c3af19698269";
    }, /reviewed pin/u],
    ["prior reviewed revision in both profiles", candidate => {
      object(object(candidate.profile).standard).revision = "2adf2ea794cbdccede514798385fccce65a9fb45";
      object(object(candidate.titleProfile).standard).revision = "2adf2ea794cbdccede514798385fccce65a9fb45";
    }, /reviewed pin/u],
    ["prior retained evidence bytes", candidate => {
      candidate.evidenceSha256 = "e08a8e7c067e953f4ae7b79d5cf96b35fbea4cf237f1864bee14e6efa7a27a58";
    }, /evidence bytes/u],
    ["retained evidence bytes", candidate => { candidate.evidenceSha256 = "a".repeat(64); }, /evidence bytes/u],
    ["evidence location", candidate => { object(object(candidate.profile).evidence).path = "elsewhere.tar.gz"; }, /reviewed adoption/u],
    ["premature adoption", candidate => { object(candidate.profile).status = "adopted"; }, /reviewed adoption/u],
    ["retired pending obligation restored", candidate => { object(candidate.profile).pending = [{ rule: "module and root tests with smoke and isolate", until: "release of @get-modular/effect/testing" }]; }, /reviewed adoption/u],
    ["native gate no-op", candidate => { object(object(candidate.manifest).scripts)["qualification:host-native:check"] = "echo passed"; }, /native qualification command/u],
    ["native gate missing", candidate => { delete object(object(candidate.manifest).scripts)["qualification:host-native:check"]; }, /native qualification command/u],
    ["trial adapter classification removed", candidate => { object(candidate.profile).outerAdapters = []; }, /reviewed adoption/u],
    ["trial adapter claims production", candidate => { object(candidate.profile).outerAdapters = [{ classification: "production" }]; }, /reviewed adoption/u],
    ["missing DOM testing export", candidate => { delete object(object(candidate.hostManifest).exports)["./dom/testing"]; }, /fixture DOM testing export/u],
    ["redirected DOM testing export", candidate => { object(object(candidate.hostManifest).exports)["./dom/testing"] = { import: "./dist/index.js" }; }, /fixture DOM testing export/u],
    ["claim leaf classification removed", candidate => {
      const rows = object(candidate.profile).boundaries;
      assert.ok(Array.isArray(rows));
      const boundary = rows.map(object).find(row => row.id === "connections");
      assert.ok(boundary);
      const paths = boundary.sources;
      assert.ok(Array.isArray(paths));
      boundary.sources = paths.filter(path => path !== "packages/host/src/features/connections/contracts/claim.ts");
    }, /reviewed adoption/u],
    ["claim helper classification removed", candidate => {
      const rows = object(candidate.profile).boundaries;
      assert.ok(Array.isArray(rows));
      const boundary = rows.map(object).find(row => row.id === "connections");
      assert.ok(boundary);
      const paths = boundary.sources;
      assert.ok(Array.isArray(paths));
      boundary.sources = paths.filter(path => path !== "packages/host/src/features/connections/application/records/asset-claims.ts");
    }, /reviewed adoption/u],
    ["claim leaf runtime allowance", candidate => {
      const rows = object(candidate.profile).boundaries;
      assert.ok(Array.isArray(rows));
      const boundary = rows.map(object).find(row => row.id === "connections");
      assert.ok(boundary);
      const paths = boundary.typesOnly;
      assert.ok(Array.isArray(paths));
      boundary.typesOnly = paths.filter(path => path !== "packages/host/src/features/connections/contracts/claim.ts");
    }, /reviewed adoption/u],
    ["claim runtime evidence removed", candidate => {
      const rows = object(candidate.profile).boundaries;
      assert.ok(Array.isArray(rows));
      const boundary = rows.map(object).find(row => row.id === "connections");
      assert.ok(boundary);
      const paths = boundary.tests;
      assert.ok(Array.isArray(paths));
      boundary.tests = paths.filter(path => path !== "packages/host/test/features/connections/asset-claims.test.ts");
    }, /reviewed adoption/u],
    ["stale revision rejection evidence removed", candidate => {
      const rows = object(candidate.profile).boundaries;
      assert.ok(Array.isArray(rows));
      const boundary = rows.map(object).find(row => row.id === "connections");
      assert.ok(boundary);
      const paths = boundary.tests;
      assert.ok(Array.isArray(paths));
      boundary.tests = paths.filter(path => path !== "packages/host/test/features/connections/claim-compatibility.test.ts");
    }, /reviewed adoption/u],
    ["Host claim test selection no-op", candidate => { object(object(candidate.hostManifest).scripts).test = "echo passed"; }, /normal test selection/u],
    ["wildcard exception", candidate => {
      object(candidate.profile).exceptions = ["packages/host/**"];
    }, /reviewed adoption/u],
    ["stale exception path", candidate => {
      object(candidate.profile).exceptions = ["packages/host/src/composition/removed.root.ts"];
    }, /reviewed adoption/u],
    ["echo-only leaf", candidate => { object(object(candidate.manifest).scripts)["architecture:host-profile"] = "echo passed"; }, /enforcement command/u],
    ["true-only leaf", candidate => { object(object(candidate.manifest).scripts)["architecture:host-profile"] = "true"; }, /enforcement command/u],
    ["tests without the actual checker", candidate => {
      object(object(candidate.manifest).scripts)["architecture:host-profile"] = "node --test tests/host-consumer-profile.test.ts";
    }, /enforcement command/u],
    ["missing leaf", candidate => { delete object(object(candidate.manifest).scripts)["architecture:host-profile"]; }, /enforcement command/u],
  ];
  for (const [name, mutate, expected] of mutations) await context.test(name, () => {
    const candidate = structuredClone(input);
    mutate(candidate);
    assert.throws(() => validateHostConsumerProfile(candidate), expected);
  });
  for (const gate of ["architecture:check", "architecture:check:fast"]) await context.test(`${gate} native path`, () => {
    const candidate = structuredClone(input);
    const scripts = object(object(candidate.manifest).scripts);
    scripts[gate] = String(scripts[gate]).split("&&").map(part => part.trim())
      .filter(part => part !== "pnpm qualification:host-native:check").join(" && ");
    assert.throws(() => validateHostConsumerProfile(candidate), /must run native qualification/u);
  });
  for (const gate of ["architecture:check", "architecture:check:fast"]) await context.test(gate, () => {
    const candidate = structuredClone(input);
    object(object(candidate.manifest).scripts)[gate] = "echo passed";
    assert.throws(() => validateHostConsumerProfile(candidate), /must run the host profile/u);
  });
});

test("Host feature inventory rejects unclassified and stale boundaries", async () => {
  const input = await readHostProfileInput(root);
  const features = object(input.profile).features;
  assert.ok(Array.isArray(features) && features.every(value => typeof value === "string"));
  const names = features.map(value => String(value));
  validateHostFeatureInventory(names);
  assert.throws(() => validateHostFeatureInventory([...names, "unreviewed-change"]), /unknown or stale/u);
  assert.throws(() => validateHostFeatureInventory(names.slice(1)), /unknown or stale/u);
});

test("new declarations inside an existing feature and new roots require classification", async () => {
  const input = await readHostProfileInput(root);
  const profile = object(input.profile);
  assert.ok(Array.isArray(profile.declarations) && Array.isArray(profile.roots));
  const files = [...profile.declarations, ...profile.roots].map(value => String(value));
  validateHostCompositionInventory(files);
  assert.throws(() => validateHostCompositionInventory([
    ...files, "packages/host/src/features/commands/composition/hidden.declaration.ts",
  ]), /declaration classification/u);
  assert.throws(() => validateHostCompositionInventory(files.slice(1)), /declaration classification/u);
  assert.throws(() => validateHostCompositionInventory([
    ...files, "packages/host/src/composition/hidden.root.ts",
  ]), /root classification/u);
});

test("actual source mutants reject graph and contract drift", async () => {
  const input = await readHostProfileInput(root);
  const boundaries = object(input.profile).boundaries;
  assert.ok(Array.isArray(boundaries));
  const paths = boundaries.flatMap(value => {
    const sources = object(value).sources;
    assert.ok(Array.isArray(sources));
    return sources.map(path => String(path));
  });
  await fixture(Object.fromEntries(paths.map(path => [path, "export type Fixture = string;\n"])), async directory => {
    await checkHostBoundarySources(directory);
    const claim = "packages/host/src/features/connections/contracts/claim.ts";
    await writeFile(join(directory, claim), "export const mint = () => \"renderer-token\";\n");
    await assert.rejects(checkHostBoundarySources(directory), /connections type-only source exports a runtime value/u);
    await writeFile(join(directory, claim), 'export * from "@get-modular/resources";\n');
    await assert.rejects(checkHostBoundarySources(directory), /connections type-only export facts are unavailable/u);
    await writeFile(join(directory, claim), "export type Claim = string;\n");
    await checkHostBoundarySources(directory);
    const messages = "packages/host/src/features/connections/contracts/messages.ts";
    await writeFile(join(directory, messages), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /connections type-only source exports a runtime value/u);
    await writeFile(join(directory, messages), 'export * from "@get-modular/resources";\n');
    await assert.rejects(checkHostBoundarySources(directory), /connections type-only export facts are unavailable/u);
    await writeFile(join(directory, messages), "export type Message = string;\n");
    const clientRoot = "packages/host/src/client/composition/hidden.root.ts";
    await writeFile(join(directory, clientRoot), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /client fixed-feature cannot own a composition graph/u);
    await rm(join(directory, clientRoot));
    const factory = "packages/host/src/client/composition/client.factory.ts";
    for (const name of ["@get-modular/assembly", "@get-modular/core", "@get-modular/effect", "effect"]) {
      await writeFile(join(directory, factory), `import "${name}";\nexport const factory = () => undefined;\n`);
      await assert.rejects(checkHostBoundarySources(directory), /client imports a forbidden composition or executor package/u);
    }
    await writeFile(join(directory, factory), "export type Factory = string;\n");
    const domRoot = "packages/host/src/dom/hidden.root.ts";
    await writeFile(join(directory, domRoot), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /dom adapter cannot own a composition graph/u);
    await rm(join(directory, domRoot));
    const domAttempt = "packages/host/src/dom/attempt.ts";
    await writeFile(join(directory, domAttempt), 'import "@get-modular/effect";\nexport const attempt = () => undefined;\n');
    await assert.rejects(checkHostBoundarySources(directory), /dom imports a forbidden composition or executor package/u);
    await writeFile(join(directory, domAttempt), "export type Fixture = string;\n");
    const reactRoot = "packages/host/src/react/hidden.root.ts";
    await writeFile(join(directory, reactRoot), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /react adapter cannot own a composition graph/u);
    await rm(join(directory, reactRoot));
    const hidden = "packages/host/src/features/version-changes/composition/hidden.declaration.ts";
    await writeFile(join(directory, hidden), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /unknown scoped declaration/u);
    await rm(join(directory, hidden));
    await writeFile(join(directory, "packages/host/src/client/contracts.ts"), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /client type-only source exports a runtime value/u);
    await writeFile(join(directory, "packages/host/src/client/contracts.ts"), 'export * from "@get-modular/resources";\n');
    await assert.rejects(checkHostBoundarySources(directory), /client type-only export facts are unavailable/u);
    await rm(join(directory, "packages/host/src/client/contracts.ts"));
    await assert.rejects(checkHostBoundarySources(directory), /client is missing a classified source/u);
  });
});
