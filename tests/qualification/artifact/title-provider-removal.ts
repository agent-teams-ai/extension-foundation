import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { execPath } from "node:process";
import type { TitleProviderRemovalInputs } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";
import { runFile, sha256 } from "./native-tools.ts";
import { titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

/** Uses an already installed Title TEST project with its reviewed driver/adapter, never a new runtime implementation. */
export async function qualifyTitleProviderRemoval(repository: string, host: string, input: TitleProviderRemovalInputs) {
  assert.equal(JSON.parse(await readFile(join(host, "node_modules/live-module-updates/package.json"), "utf8")).version, titleLmuVersion);
  for (const directory of [input.stagingRoot, input.scratchRoot, input.cleanupJournalRoot]) await mkdir(directory, { recursive: true });
  async function diagnosed(phase: "compiler" | "child", args: readonly string[], options: Parameters<typeof runFile>[2]) {
    const bounded = (value: unknown) => typeof value === "string"
      ? { text: Buffer.from(value).subarray(-32768).toString("utf8"), truncated: Buffer.byteLength(value) > 32768 }
      : { text: "", truncated: false };
    const retain = async (status: "returned" | "failed", value: unknown) => {
      const own = (key: string): unknown => value !== null && typeof value === "object"
        ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined;
      await writeFile(join(host, "title-provider-removal-" + phase + "-diagnostics.json"), JSON.stringify({ status,
        stdout: bounded(own("stdout")), stderr: bounded(own("stderr")),
        code: typeof own("code") === "number" ? own("code") : null,
      }), { flag: "wx", mode: 0o600 });
    };
    const result = await runFile(execPath, args, options).catch(async cause => {
      await retain("failed", cause);
      throw cause;
    });
    await retain("returned", result);
    return result;
  }
  const sourcePath = join(repository, "fixtures/composed-review-consumer/qualification/title-provider-removal.ts");
  const source = await readFile(sourcePath, "utf8");
  await writeFile(join(host, "qualification/title-provider-removal.ts"), source
    .replaceAll('"../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js"', '"./run-title-adapter.js"')
    .replaceAll('"../../../tests/fixtures/packaged-artifact/title-chain-inputs.js"', '"../title-chain-inputs.js"')
    .replaceAll('"../', '"../src/'), { flag: "wx" });
  await writeFile(join(host, "qualification/title-provider-removal-composition.ts"),
    await readFile(join(repository, "fixtures/composed-review-consumer/qualification/title-provider-removal-composition.ts")), { flag: "wx" });
  await writeFile(join(host, "qualification/title-provider-removal-entry.ts"),
    'import {readFile} from "node:fs/promises";\nimport {observeTitleProviderRemoval} from "./title-provider-removal.js";\n' +
    'const input=JSON.parse(await readFile("title-provider-removal.json","utf8")) as Parameters<typeof observeTitleProviderRemoval>[0];\n' +
    'console.log(JSON.stringify(await observeTitleProviderRemoval(input)));\n', { flag: "wx" });
  await writeFile(join(host, "title-provider-removal.json"), JSON.stringify(input), { flag: "wx", mode: 0o600 });
  await writeFile(join(host, "qualification/title-provider-removal.tsconfig.json"), JSON.stringify({
    extends: "./title-authoring.tsconfig.json", files: ["title-provider-removal-entry.ts", "title-provider-removal.ts", "run-title-adapter.ts"],
    compilerOptions: { outDir: "../title-provider-removal-output" },
  }), { flag: "wx" });
  const checked = await diagnosed("compiler", [join(host, "node_modules/typescript/bin/tsc"), "--project", "qualification/title-provider-removal.tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerInputs.every(path => path.startsWith(host + "/")));
  const observed = await diagnosed("child", [join(host, "title-provider-removal-output/qualification/title-provider-removal-entry.js")],
    { cwd: host, timeout: 180_000, maxBuffer: 1024 * 1024 });
  const result: unknown = JSON.parse(observed.stdout);
  await writeFile(join(host, "title-provider-removal-report.json"), JSON.stringify(result), { flag: "wx" });
  return { result, compilerInputs, sourceDigest: sha256(source) };
}
