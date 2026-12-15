import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { build } from "esbuild";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const solver = join(root, "solver");
const target = resolve(process.env["CARGO_TARGET_DIR"] ?? join(root, ".cache/cargo"));
const executor = createProcessExecutor(createNodeProcessAdapter());
const compiled = await executor.run({ command: "cargo", args: ["+1.92.0", "build", "--release", "--locked",
  "--target", "wasm32-unknown-unknown", "--target-dir", target], cwd: solver, timeoutMs: 600_000,
  strictUtf8: true, maxCaptureBytesTotal: 4_194_304 });
if (compiled.exitCode !== 0 || compiled.signal !== null) {
  // Cargo output may include local paths or registry credentials. Report only a
  // bounded hint and process status; never copy raw compiler output to logs.
  const stderr = compiled.stderr;
  const hint = /no space left on device|disk full/iu.test(stderr) ? "storage"
    : /can't find crate for `(?:std|core)`|target may not be installed|rust-std.*not installed/iu.test(stderr) ? "target"
      : /failed to (?:fetch|download|get)|could not resolve|network is unreachable|timeout was reached/iu.test(stderr) ? "dependency-fetch"
        : /could not compile|error\[E\d+\]|linking with .+ failed/iu.test(stderr) ? "compile-or-link" : "unclassified";
  throw new Error(`artifact-planner-wasm-build-failed: hint=${hint} exit=${String(compiled.exitCode)} signal=${String(compiled.signal)}`);
}
const wasm = join(target, "wasm32-unknown-unknown/release/c6a_pubgrub_wasm_spike.wasm");
const bytes = Uint8Array.from(await readFile(wasm));
const module = await WebAssembly.compile(bytes);
if (WebAssembly.Module.imports(module).length !== 0) throw new Error("artifact-planner-unexpected-wasm-import");
await mkdir(join(root, "dist/solver-source/src"), { recursive: true });
await copyFile(wasm, join(root, "dist/solver.wasm"));
await build({ absWorkingDir: root, entryPoints: ["src/index.ts"], outfile: "dist/index.js", bundle: true,
  format: "esm", platform: "neutral", target: "es2024", legalComments: "external", sourcemap: false });
for (const name of ["NOTICE", "LICENSE.pubgrub", "LICENSE.semver"]) {
  await copyFile(join(solver, name), join(root, "dist", name));
}
for (const name of ["Cargo.toml", "Cargo.lock", "rust-toolchain.toml", "src/lib.rs"]) {
  await copyFile(join(solver, name), join(root, "dist/solver-source", name));
}
