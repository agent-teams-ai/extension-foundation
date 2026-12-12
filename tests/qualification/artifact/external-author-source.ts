import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, opendir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { build } from "esbuild";
import { compile, contractName, installContractOnly, pack, writeProject, type Pnpm } from "./author-project.ts";
import { AuthoringRefusal } from "./authoring-refusal.ts";
import { runNativeFile, sha256 } from "./native-tools.ts";

/** Bounds of this local development profile, not ecosystem or runtime capacity. */
export const authorSourceLimits = Object.freeze({ files: 32, bytes: 512 * 1024, entries: 256, depth: 8 });
export const externalAuthorName = "@ef-qualification/external-review-author";

async function selectedCompilerLibraries(compiler: string) {
  const manifestPath = await realpath(resolve(dirname(compiler), "..", "package.json"));
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
    readonly version: string; readonly optionalDependencies: Readonly<Record<string, string>>;
  };
  const nativeName = "@typescript/typescript-linux-x64";
  assert.equal(manifest.optionalDependencies[nativeName], manifest.version,
    "The selected Linux x64 compiler must pin its native standard-library package");
  const nativeManifestPath = createRequire(manifestPath).resolve(nativeName + "/package.json");
  const native = JSON.parse(await readFile(nativeManifestPath, "utf8")) as { readonly name: string; readonly version: string };
  assert.equal(native.name, nativeName);
  assert.equal(native.version, manifest.version, "The native compiler and wrapper must belong to the same exact cohort");
  return await realpath(join(dirname(nativeManifestPath), "lib"));
}

async function snapshotSources(source: string, destination: string) {
  const root = await realpath(source);
  if (!(await lstat(root)).isDirectory()) throw new AuthoringRefusal("source-unavailable");
  const files: { readonly path: string; readonly digest: string }[] = [];
  let entries = 0;
  let bytes = 0;
  async function visit(path: string, depth: number): Promise<void> {
    if (depth > authorSourceLimits.depth) throw new AuthoringRefusal("source-limits");
    const directory = await opendir(join(root, path));
    for await (const item of directory) {
      if (++entries > authorSourceLimits.entries) throw new AuthoringRefusal("source-limits");
      const name = join(path, item.name);
      if (item.isSymbolicLink()) throw new AuthoringRefusal("source-profile");
      if (item.isDirectory()) { await visit(name, depth + 1); continue; }
      if (!item.isFile()) throw new AuthoringRefusal("source-profile");
      if (!name.endsWith(".ts")) continue;
      if (name.endsWith(".d.ts")) throw new AuthoringRefusal("source-profile");
      if (files.length >= authorSourceLimits.files) throw new AuthoringRefusal("source-limits");
      const metadata = await lstat(join(root, name));
      if (!metadata.isFile() || metadata.isSymbolicLink()) throw new AuthoringRefusal("source-profile");
      if (metadata.size > authorSourceLimits.bytes - bytes) throw new AuthoringRefusal("source-limits");
      const content = await readFile(join(root, name));
      bytes += content.length;
      if (bytes > authorSourceLimits.bytes) throw new AuthoringRefusal("source-limits");
      if (!Buffer.from(content.toString("utf8")).equals(content)) throw new AuthoringRefusal("source-profile");
      await mkdir(dirname(join(destination, name)), { recursive: true });
      await writeFile(join(destination, name), content, { flag: "wx" });
      files.push({ path: name, digest: sha256(content) });
    }
  }
  await visit("", 0);
  files.sort((a, b) => a.path.localeCompare(b.path));
  if (!files.some(file => file.path === "index.ts")) throw new AuthoringRefusal("source-entry-missing");
  return { files, bytes };
}

/** Compile only the supplied semantic contract and captured local author files. */
export async function buildExternalAuthor(input: {
  readonly source: string;
  readonly project: string;
  readonly destination: string;
  readonly compiler: string;
  readonly contractArchive: string;
  readonly declarations: Uint8Array;
  readonly pnpm: Pnpm;
}) {
  const { project, compiler, contractArchive, pnpm } = input;
  await writeProject(project, externalAuthorName, { [contractName]: `file:${contractArchive}` });
  const captured = await snapshotSources(input.source, project);
  const contractCheck = ".review-contract-check.ts";
  await writeFile(join(project, contractCheck), `import type { ReviewPlugin, QuotaPlugin } from "${contractName}";\n` +
    'import * as implementation from "./index.js";\n' +
    'const checked: ReviewPlugin & QuotaPlugin = implementation;\nvoid checked;\n', { flag: "wx" });
  await installContractOnly(pnpm, project);
  const compilerInputs = await compile(compiler, project, [...captured.files.map(file => file.path), contractCheck], false).catch((error: unknown) => {
    if (error instanceof Error && error.message.startsWith("Installed author/Host typecheck failed:")) {
      throw new AuthoringRefusal("source-typecheck", error, error.message.slice(0, 8_192));
    }
    throw error;
  });
  const contractRoot = await realpath(join(project, "node_modules", contractName));
  const compilerRoot = await selectedCompilerLibraries(compiler);
  const sourceInputs = new Set(captured.files.map(file => join(project, file.path)));
  sourceInputs.add(join(project, contractCheck));
  let installedContractRead = false;
  for (const path of compilerInputs) {
    const canonical = await realpath(path);
    if (canonical.startsWith(contractRoot + sep)) {
      assert.ok(canonical.endsWith(".d.ts"), "The compiler must consume contract declarations");
      installedContractRead = true;
    } else if (!(dirname(canonical) === compilerRoot && /^lib(?:\.[a-z0-9.-]+)?\.d\.ts$/u.test(basename(canonical)) || sourceInputs.has(canonical))) {
      throw new AuthoringRefusal("source-declarations");
    }
  }
  assert.ok(installedContractRead, "The author must use the installed semantic contract declarations");
  const emitted = join(project, "compiled");
  await rename(join(project, "output"), emitted);
  const localRuntimeFiles = new Set(captured.files.map(file => join(emitted, file.path.slice(0, -3) + ".js")));
  let runtimeImportRefused = false;
  const bundled = await build({ absWorkingDir: project, entryPoints: [join(emitted, "index.js")],
    bundle: true, platform: "neutral", format: "esm", target: "es2024", outfile: "output/index.js",
    write: false, metafile: true, logLevel: "silent", plugins: [{ name: "review-local-runtime-inputs", setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        if (args.kind === "entry-point") return undefined;
        const path = resolve(args.resolveDir, args.path);
        if ((!args.path.startsWith("./") && !args.path.startsWith("../")) || !localRuntimeFiles.has(path)) {
          runtimeImportRefused = true;
          return { errors: [{ text: "This review authoring profile permits only captured local runtime imports" }] };
        }
        return { path };
      });
    } }] }).catch((error: unknown) => {
    if (runtimeImportRefused) throw new AuthoringRefusal("runtime-import", error);
    throw error;
  });
  assert.ok(Object.keys(bundled.metafile.inputs).every(path => localRuntimeFiles.has(resolve(project, path))),
    "Bundled runtime inputs must all belong to the compiled author snapshot");
  assert.ok(Object.values(bundled.metafile.outputs).every(output => output.imports.length === 0),
    "The author artifact must not retain external runtime imports");
  assert.equal(bundled.outputFiles.length, 1);
  const executable = bundled.outputFiles[0]!.contents;
  await mkdir(join(project, "output"));
  await writeFile(join(project, "output", "index.js"), executable);
  for (const file of captured.files) {
    const name = file.path.slice(0, -3) + ".d.ts";
    await mkdir(dirname(join(project, "output", name)), { recursive: true });
    await copyFile(join(emitted, name), join(project, "output", name));
  }
  await writeFile(join(project, "output", "contributions.json"), input.declarations);
  const configuration = sha256(await readFile(join(project, "tsconfig.json")));
  await writeProject(project, externalAuthorName, {}, { [contractName]: "0.0.0" });
  const archive = await pack(pnpm, project, input.destination);
  assert.ok((await lstat(archive)).size <= 8 * 1024 * 1024, "Author package exceeds the selected development archive budget");
  const packed = (await runNativeFile("tar", ["-xOzf", archive, "package/output/index.js"],
    { encoding: "buffer", timeout: 30_000, maxBuffer: 4 * 1024 * 1024 })).stdout;
  assert.deepEqual(packed, Buffer.from(executable), "The packed executable must be the checked bundle");
  return { archive, source: packed, capture: captured, compilerConfiguration: configuration,
    compilerInputs: compilerInputs.map(path => relative(project, path)),
    bundleInputs: Object.keys(bundled.metafile.inputs).sort(),
    executable: sha256(packed), archiveDigest: sha256(await readFile(archive)) };
}
