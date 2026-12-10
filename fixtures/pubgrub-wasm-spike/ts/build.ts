import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cargoTarget = process.env["CARGO_TARGET_DIR"] ?? join(root, "target");
await mkdir(join(root, "dist/types"), { recursive: true });
const wasm = join(cargoTarget, "wasm32-unknown-unknown/release/c6a_pubgrub_wasm_spike.wasm");
await copyFile(wasm, join(root, "dist/solver.wasm"));
await build({ absWorkingDir: root, entryPoints: ["ts/index.ts"], outfile: "dist/index.js", bundle: true, format: "esm",
  platform: "neutral", target: "es2024", legalComments: "external", sourcemap: false });
const executor = createProcessExecutor(createNodeProcessAdapter());
const declarations = await executor.run({ command: process.execPath,
  args: [join(root, "node_modules/typescript/bin/tsc"), "--project", join(root, "tsconfig.types.json")], cwd: root, timeoutMs: 60_000 });
if (declarations.exitCode !== 0) { throw new Error("declaration-build-failed", { cause: declarations }); }
const bytes = await readFile(join(root, "dist/solver.wasm")); const glue = await readFile(join(root, "dist/index.js"));
const module = await WebAssembly.compile(bytes);
const artifact = { wasmBytes: bytes.length, wasmGzipBytes: gzipSync(bytes).length, glueBytes: glue.length, glueGzipBytes: gzipSync(glue).length,
  wasmSha256: createHash("sha256").update(bytes).digest("hex"), glueSha256: createHash("sha256").update(glue).digest("hex"),
  imports: WebAssembly.Module.imports(module), exports: WebAssembly.Module.exports(module) };
await mkdir(join(root, "results"), { recursive: true });
await writeFile(join(root, "results/build.json"), JSON.stringify(artifact, null, 2) + "\n");
console.log(JSON.stringify(artifact, null, 2));
