import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { build } from "esbuild";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { record } from "./engine.ts";
import { qualifyBrowser } from "./browser.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const executor = createProcessExecutor(createNodeProcessAdapter());
const consumer = await mkdtemp(join(tmpdir(), "c6a-packed-consumer-"));
const packageDirectory = join(root, "artifacts"); await mkdir(packageDirectory, { recursive: true });
try {
  const packed = await executor.run({ command: "npm", args: ["pack", "--json", "--ignore-scripts", "--pack-destination", packageDirectory],
    cwd: root, timeoutMs: 60_000 });
  if (packed.exitCode !== 0) { throw new Error("private-pack-failed", { cause: packed }); }
  const information: unknown = JSON.parse(packed.stdout);
  if (!Array.isArray(information) || information.length !== 1) { throw new Error("pack-receipt-invalid"); }
  const receipt = record(information[0]);
  if (typeof receipt["filename"] !== "string" || typeof receipt["integrity"] !== "string") { throw new Error("pack-identity-invalid"); }
  const archive = join(packageDirectory, receipt["filename"]);
  await writeFile(join(consumer, "package.json"), JSON.stringify({ name: "isolated-c6a-consumer", private: true, type: "module" }) + "\n");
  const installation = await executor.run({ command: "npm", args: ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--omit=dev", "--package-lock=false", archive],
    cwd: consumer, timeoutMs: 60_000 });
  if (installation.exitCode !== 0) { throw new Error("isolated-archive-install-failed", { cause: installation }); }
  const installed = await readdir(join(consumer, "node_modules"));
  if (installed.some(value => value !== "@private" && value !== ".package-lock.json")) { throw new Error("unexpected-runtime-dependency"); }
  await writeFile(join(consumer, "contract.ts"), [
    'import { createEngine, plan, type PlannerInput, type PlanResult } from "@private/c6a-resolver-spike";',
    'export const invoke = async (bytes: Uint8Array<ArrayBuffer>, input: PlannerInput): Promise<PlanResult> => plan(input, await createEngine(bytes));',
    "",
  ].join("\n"));
  await writeFile(join(consumer, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true,
    module: "NodeNext", moduleResolution: "NodeNext", target: "ES2024", lib: ["ES2024", "DOM"], types: [] }, files: ["contract.ts"] }) + "\n");
  const declarations = await executor.run({ command: process.execPath,
    args: [join(root, "node_modules/typescript/bin/tsc"), "--project", join(consumer, "tsconfig.json")], cwd: consumer, timeoutMs: 60_000 });
  if (declarations.exitCode !== 0) { throw new Error("isolated-declarations-failed", { cause: declarations }); }
  await build({ absWorkingDir: root, entryPoints: ["ts/packed-node.ts", "ts/worker-node.ts"], outdir: consumer,
    bundle: true, format: "esm", platform: "node", target: "node24", external: ["@private/c6a-resolver-spike"] });
  await writeFile(join(consumer, "node-bootstrap.js"), [
    'import * as api from "@private/c6a-resolver-spike";',
    'import { runNode } from "./packed-node.js";',
    'await runNode(api, new URL(import.meta.resolve("@private/c6a-resolver-spike/solver.wasm")), () => import("@private/c6a-resolver-spike/ts/planner.ts"));',
    "",
  ].join("\n"));
  await writeFile(join(consumer, "worker-bootstrap.js"), [
    'import * as api from "@private/c6a-resolver-spike";',
    'import { runWorker } from "./worker-node.js";',
    'await runWorker(api, new URL(import.meta.resolve("@private/c6a-resolver-spike/solver.wasm")));',
    "",
  ].join("\n"));
  const executed = await executor.run({ command: process.execPath, args: [join(consumer, "node-bootstrap.js")], cwd: consumer, timeoutMs: 60_000 });
  if (executed.exitCode !== 0) { throw new Error("isolated-runtime-failed", { cause: executed }); }
  const node: unknown = JSON.parse(await readFile(join(consumer, "packed-node.json"), "utf8"));
  const result: { archive: string; integrity: string; archiveSha256: string; runtimeDependencies: readonly string[];
    isolatedDeclarations: string; node: unknown; browser: object } = { archive: receipt["filename"], integrity: receipt["integrity"],
    archiveSha256: createHash("sha256").update(await readFile(archive)).digest("hex"),
    runtimeDependencies: [], isolatedDeclarations: "passed", node, browser: { status: "not-run", reason: "browser execution is separately required" } };
  await writeFile(join(root, "results/packed.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(executed.stdout);
  if (!process.argv.includes("--node-only")) {
    try { result.browser = await qualifyBrowser(root, consumer); }
    catch (cause) {
      result.browser = { status: "failed", error: cause instanceof Error ? cause.message : String(cause) };
      await writeFile(join(root, "results/packed.json"), JSON.stringify(result, null, 2) + "\n"); throw cause;
    }
  }
  await writeFile(join(root, "results/packed.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({ archive, sha256: result.archiveSha256, isolatedDeclarations: "passed", browser: result.browser }));
} finally { await rm(consumer, { recursive: true, force: true }); }
