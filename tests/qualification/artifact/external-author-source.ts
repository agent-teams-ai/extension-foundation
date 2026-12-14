import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, opendir, readFile, readdir, realpath, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { build } from "esbuild";
import { parse } from "yaml";
import { compile, contractName, installContractOnly, pack, writeProject, type Pnpm } from "./author-project.ts";
import { AuthoringRefusal } from "./authoring-refusal.ts";
import { runNativeFile, sha256 } from "./native-tools.ts";

/** Bounds of this local development profile, not ecosystem or runtime capacity. */
export const authorSourceLimits = Object.freeze({ files: 32, bytes: 512 * 1024, entries: 256, depth: 8 });
export const externalAuthorName = "@ef-qualification/external-review-author";

/** A finite opt-in pure-JavaScript cohort already present in the repository lock.
 * This is not a general dependency trust policy or a plugin sandbox.
 */
export const npmAuthorProfile = "strip-ansi-v1" as const;
const npmAuthorPackages = Object.freeze({
  "strip-ansi": { version: "7.2.0", integrity: "sha512-yDPMNjp4WyfYBkHnjIRLfca1i6KMyGCtsVgoKe/z1+6vukgaENdgGBZt+ZmKPc4gavvEZ5OgHfHdrazhgNyG7w==" },
  "ansi-regex": { version: "6.3.0", integrity: "sha512-WpDfL7NO6j7tH88IDBNVdUJxDh9nmCteAVW9dsep846XdwF4naCBK+/tGLX3KJgcpgMRXCFlTM2hKGoK9FsdrQ==" },
});
type NpmAuthorPackage = keyof typeof npmAuthorPackages;
const lockRecord = (value: unknown): Record<string, unknown> => {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
};

async function installNpmAuthorProfile(pnpm: Pnpm, project: string, contractArchive: string) {
  // Author sources never supply package scripts, hooks, registry URLs or workspace configuration.
  await writeFile(join(project, "pnpm-workspace.yaml"), JSON.stringify({ packages: [],
    overrides: { "ansi-regex": npmAuthorPackages["ansi-regex"].version } }));
  const common = ["--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  await pnpm(["install", "--lockfile-only", ...common], project);
  const lockPath = join(project, "pnpm-lock.yaml");
  const lockBytes = await readFile(lockPath);
  assert.ok(lockBytes.length <= 65_536);
  const lock = lockRecord(parse(lockBytes.toString("utf8")));
  const packages = lockRecord(lock.packages);
  const snapshots = lockRecord(lock.snapshots);
  const contractKeys = Object.keys(packages).filter(key => key.startsWith(contractName + "@file:"));
  assert.equal(contractKeys.length, 1);
  const contractKey = contractKeys[0]!;
  const registryKeys = Object.entries(npmAuthorPackages).map(([name, item]) => name + "@" + item.version);
  const keys = [contractKey, ...registryKeys].sort();
  assert.deepEqual(Object.keys(packages).sort(), keys);
  assert.deepEqual(Object.keys(snapshots).sort(), keys);
  assert.equal(lockRecord(lockRecord(packages[contractKey]).resolution).integrity,
    "sha512-" + createHash("sha512").update(await readFile(contractArchive)).digest("base64"));
  assert.deepEqual(snapshots[contractKey], {});
  for (const [name, item] of Object.entries(npmAuthorPackages)) {
    assert.deepEqual(lockRecord(lockRecord(packages[name + "@" + item.version]).resolution), { integrity: item.integrity });
  }
  assert.deepEqual(snapshots["strip-ansi@7.2.0"], { dependencies: { "ansi-regex": "6.3.0" } });
  assert.deepEqual(snapshots["ansi-regex@6.3.0"], {});
  const direct = lockRecord(lockRecord(lockRecord(lock.importers)["."]).dependencies);
  assert.deepEqual(Object.keys(direct).sort(), [contractName, "strip-ansi"].sort());
  assert.equal(lockRecord(direct["strip-ansi"]).version, npmAuthorPackages["strip-ansi"].version);
  assert.equal(lockRecord(direct[contractName]).version, contractKey.slice(contractName.length + 1));
  await pnpm(["install", "--frozen-lockfile", ...common], project);
  assert.deepEqual(await readFile(lockPath), lockBytes);

  const directRoot = await realpath(join(project, "node_modules", "strip-ansi"));
  const roots = new Map<NpmAuthorPackage, string>([
    ["strip-ansi", directRoot], ["ansi-regex", await realpath(join(dirname(directRoot), "ansi-regex"))],
  ]);
  const notices: string[] = [];
  const licenses: Record<string, string> = {};
  for (const [name, root] of roots) {
    assert.ok(root.startsWith(project + sep));
    const metadata = lockRecord(JSON.parse(await readFile(join(root, "package.json"), "utf8")));
    assert.equal(metadata.name, name);
    assert.equal(metadata.version, npmAuthorPackages[name].version);
    assert.equal(metadata.license, "MIT");
    assert.equal(metadata.type, "module");
    const names = (await readdir(root)).filter(file => /^license(?:\.md|\.txt)?$/iu.test(file));
    assert.equal(names.length, 1);
    const notice = await readFile(join(root, names[0]!), "utf8");
    assert.ok(notice.length > 0 && notice.length <= 16_384 && !notice.includes("*/"));
    licenses[name] = sha256(Buffer.from(notice));
    notices.push(name + "@" + npmAuthorPackages[name].version + "\n" + notice);
  }
  return { roots, banner: "/*!\n" + notices.join("\n\n") + "\n*/",
    evidence: { profile: npmAuthorProfile, lock: sha256(lockBytes), packages: npmAuthorPackages, licenses } };
}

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
  readonly dependencyProfile?: typeof npmAuthorProfile;
}) {
  const { project, compiler, contractArchive, pnpm } = input;
  await writeProject(project, externalAuthorName, { [contractName]: `file:${contractArchive}`,
    ...(input.dependencyProfile === undefined ? {} : { "strip-ansi": npmAuthorPackages["strip-ansi"].version }) });
  const captured = await snapshotSources(input.source, project);
  const contractCheck = ".review-contract-check.ts";
  await writeFile(join(project, contractCheck), `import type { ReviewPlugin, QuotaPlugin } from "${contractName}";\n` +
    'import * as implementation from "./index.js";\n' +
    'const checked: ReviewPlugin & QuotaPlugin = implementation;\nvoid checked;\n', { flag: "wx" });
  const dependency = input.dependencyProfile === undefined ? undefined : await installNpmAuthorProfile(pnpm, project, contractArchive)
    .catch((error: unknown) => { throw new AuthoringRefusal("dependency-lock", error); });
  if (dependency === undefined) await installContractOnly(pnpm, project);
  const dependencyOwner = (path: string) => [...(dependency?.roots ?? [])].find(([, root]) => path.startsWith(root + sep));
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
    } else if (!(dependencyOwner(canonical) !== undefined && canonical.endsWith(".d.ts") || dirname(canonical) === compilerRoot && /^lib(?:\.[a-z0-9.-]+)?\.d\.ts$/u.test(basename(canonical)) || sourceInputs.has(canonical))) {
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
    write: false, metafile: true, logLevel: "silent",
    ...(dependency === undefined ? {} : { banner: { js: dependency.banner } }),
    plugins: [{ name: "review-local-runtime-inputs", setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        if (args.kind === "entry-point") return undefined;
        const path = resolve(args.resolveDir, args.path);
        const relativeImport = args.path.startsWith("./") || args.path.startsWith("../");
        if (relativeImport && localRuntimeFiles.has(path)) return { path };
        if (dependency !== undefined) {
          if (localRuntimeFiles.has(args.importer) && args.path === "strip-ansi") return undefined;
          const owner = dependencyOwner(args.importer);
          if (owner?.[0] === "strip-ansi" && args.path === "ansi-regex") return undefined;
          if (owner !== undefined && relativeImport && path.startsWith(owner[1] + sep)) return undefined;
        }
        runtimeImportRefused = true;
        return { errors: [{ text: "Runtime imports must stay within the selected authoring profile" }] };
      });
    } }] }).catch((error: unknown) => {
    if (runtimeImportRefused) throw new AuthoringRefusal("runtime-import", error);
    throw error;
  });
  const dependencyInputs: { readonly path: string; readonly digest: string }[] = [];
  const observedOwners = new Set<NpmAuthorPackage>();
  for (const path of Object.keys(bundled.metafile.inputs)) {
    const canonical = await realpath(resolve(project, path));
    if (localRuntimeFiles.has(canonical)) continue;
    const owner = dependencyOwner(canonical);
    if (owner === undefined || !/\.(?:m?js)$/u.test(canonical)) throw new AuthoringRefusal("runtime-import");
    observedOwners.add(owner[0]);
    dependencyInputs.push({ path: owner[0] + "/" + relative(owner[1], canonical), digest: sha256(await readFile(canonical)) });
  }
  if (dependency !== undefined) assert.deepEqual([...observedOwners].sort(), [...dependency.roots.keys()].sort(),
    "The dependency-backed profile must actually bundle both reviewed packages");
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
    executable: sha256(packed), archiveDigest: sha256(await readFile(archive)),
    ...(dependency === undefined ? {} : { dependencies: { ...dependency.evidence, inputs: dependencyInputs.sort((a, b) => a.path.localeCompare(b.path)) } }) };
}
