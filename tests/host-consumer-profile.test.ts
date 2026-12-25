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
  checkHostConsumerProfile,
  checkHostModules,
  readHostProfileInput,
  validateHostConsumerProfile,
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

test("the checked-in host profile passes", async () => {
  await checkHostConsumerProfile(root);
});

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
