import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execPath } from "node:process";
import { runFile } from "./native-tools.ts";

export type Pnpm = (args: readonly string[], cwd: string) => Promise<void>;
export const contractName = "@ef-qualification/document-review-contract";
export const authorName = "@ef-qualification/document-review-author";
export const alternateAuthorName = "@ef-qualification/document-review-alternate-author";
export const adapterName = "@ef-qualification/candidate-admission";

export async function writeProject(directory: string, name: string, dependencies: Record<string, string> = {},
  peerDependencies: Record<string, string> = {}) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "package.json"), JSON.stringify({
    name, version: "0.0.0", private: true, type: "module", files: ["output"],
    exports: { ".": { types: "./output/index.d.ts", import: "./output/index.js" },
      ...(name === adapterName ? { "./schema": { types: "./output/schema.d.ts", import: "./output/schema.js" },
        "./candidate-envelope.schema.json": "./output/candidate-envelope.schema.json" } : {}) },
    dependencies, peerDependencies,
  }, null, 2));
}

export async function compile(compiler: string, directory: string, files: readonly string[], nodeTypes: boolean, noEmit = false) {
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"],
      types: nodeTypes ? ["node"] : [], strict: true, noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true, skipLibCheck: false, noEmitOnError: true,
      declaration: true, outDir: "output", noEmit, rewriteRelativeImportExtensions: true,
    }, files,
  }, null, 2));
  const result = await runFile(execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }).catch((error: unknown) => {
    // Only this known compiler's bounded diagnostics are useful here. The
    // general process runner continues to keep arbitrary command output private.
    if (error instanceof Error && "stdout" in error && typeof error.stdout === "string") {
      const diagnostics = error.stdout.split(/\r?\n/u).filter(line => /error TS\d+:/u.test(line)).slice(0, 20);
      if (diagnostics.length > 0) throw new Error("Installed author/Host typecheck failed:\n" + diagnostics.join("\n"), { cause: error });
    }
    throw error;
  });
  return result.stdout.trim().split(/\r?\n/u);
}

export async function pack(pnpm: Pnpm, directory: string, destination: string) {
  await mkdir(destination);
  await pnpm(["pack", "--pack-destination", destination], directory);
  const names = (await readdir(destination)).filter(name => name.endsWith(".tgz"));
  assert.equal(names.length, 1);
  return join(destination, names[0]!);
}

export async function installContractOnly(pnpm: Pnpm, directory: string) {
  await pnpm(["install", "--lockfile-only", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  await pnpm(["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  const lock = await readFile(join(directory, "pnpm-lock.yaml"), "utf8");
  assert.ok(lock.includes(contractName));
  for (const forbidden of ["@extension-foundation/", authorName + "@", adapterName, "ajv@", "@agent-teams/"]) {
    assert.ok(!lock.includes(forbidden), `Contract-only author must not acquire ${forbidden}`);
  }
}
