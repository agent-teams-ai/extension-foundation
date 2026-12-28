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
    ["retained evidence bytes", candidate => { candidate.evidenceSha256 = "a".repeat(64); }, /evidence bytes/u],
    ["evidence location", candidate => { object(object(candidate.profile).evidence).path = "elsewhere.tar.gz"; }, /reviewed adoption/u],
    ["premature adoption", candidate => { object(candidate.profile).status = "adopted"; }, /reviewed adoption/u],
    ["retired pending obligation restored", candidate => { object(candidate.profile).pending = [{ rule: "module and root tests with smoke and isolate", until: "release of @get-modular/effect/testing" }]; }, /reviewed adoption/u],
    ["native gate no-op", candidate => { object(object(candidate.manifest).scripts)["qualification:host-native:check"] = "echo passed"; }, /native qualification command/u],
    ["native gate missing", candidate => { delete object(object(candidate.manifest).scripts)["qualification:host-native:check"]; }, /native qualification command/u],
    ["trial adapter classification removed", candidate => { object(candidate.profile).outerAdapters = []; }, /reviewed adoption/u],
    ["trial adapter claims production", candidate => { object(candidate.profile).outerAdapters = [{ classification: "production" }]; }, /reviewed adoption/u],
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

test("actual source mutants cannot turn S8 contracts into runtime code", async () => {
  const sources = {
    "packages/host/src/features/connections/contracts/messages.ts": "export type Message = string;\n",
    "packages/host/src/client/contracts.ts": "export type Client = string;\n",
  };
  await fixture(sources, async directory => {
    await checkHostBoundarySources(directory);
    const hidden = "packages/host/src/features/connections/contracts/hidden.ts";
    await writeFile(join(directory, hidden), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /connections contracts-only scope has an unknown source/u);
    await rm(join(directory, hidden));
    await writeFile(join(directory, "packages/host/src/client/contracts.ts"), "export const hidden = () => 1;\n");
    await assert.rejects(checkHostBoundarySources(directory), /client type-only source exports a runtime value/u);
    await writeFile(join(directory, "packages/host/src/client/contracts.ts"), 'export * from "@get-modular/resources";\n');
    await assert.rejects(checkHostBoundarySources(directory), /client type-only export facts are unavailable/u);
    await rm(join(directory, "packages/host/src/client/contracts.ts"));
    await assert.rejects(checkHostBoundarySources(directory), /client is missing a classified source/u);
  });
});
