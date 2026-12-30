import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { buildPlugins, installFlags, pnpm, repository, run, workspaceFile, type BuiltPlugin } from "./build-plugins.ts";
import { materializeBuiltIns } from "./built-ins.ts";

export interface Installation {
  /** The application, installed from archives only. */
  readonly app: string;
  readonly plugins: readonly BuiltPlugin[];
  /** `dave/sender`, `eve/hostile`, `eve/leak` and `dave/sender` 2.0.0. */
  readonly extra: readonly BuiltPlugin[];
  readonly desktop?: { readonly entry: string; readonly node: string; readonly plugins: readonly BuiltPlugin[] };
  readonly dispose: () => Promise<void>;
}

interface PackageFile {
  readonly dependencies: Readonly<Record<string, string>>;
  readonly devDependencies: Readonly<Record<string, string>>;
}

const packed = {
  "@extension-foundation/core": "packages/core",
  "@extension-foundation/host": "packages/host",
  "@extension-foundation/kit": "packages/kit",
  "@notes/app-contract": "fixtures/notes-contract",
  "@hana/desk": "fixtures/plugins/hana-desk",
};
/** `pnpm pack` replaces `catalog:` and `workspace:`. The packages are built before the tests run. */
async function pack(work: string): Promise<Readonly<Record<string, string>>> {
  const specifiers: Record<string, string> = {};
  for (const [name, folder] of Object.entries(packed)) {
    const out = join(work, "archives", name.replace("/", "-"));
    await mkdir(out, { recursive: true });
    await pnpm(["pack", "--config.ignore-scripts=true", "--pack-destination", out], join(repository, folder));
    const [archive] = await readdir(out);
    if (archive === undefined) throw new Error("no archive of " + name);
    specifiers[name] = "file:" + join(out, archive);
  }
  return specifiers;
}

async function copyApplication(app: string, archives: Readonly<Record<string, string>>, builtIns: readonly BuiltPlugin[]): Promise<void> {
  const source = join(repository, "fixtures/notes");
  await cp(join(source, "src"), join(app, "src"), { recursive: true });
  await cp(join(source, "desktop"), join(app, "desktop"), { recursive: true });
  const declared = JSON.parse(await readFile(join(source, "package.json"), "utf8")) as PackageFile;
  const installed = (dependencies: Readonly<Record<string, string>>) => Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => {
      if (range !== "workspace:*") {
        return [name, range];
      }
      const archive = archives[name];
      if (archive === undefined) {
        throw new Error("unpacked application dependency: " + name);
      }
      return [name, archive];
    }));
  await writeFile(join(app, "package.json"), JSON.stringify({
    name: "notes-installed", private: true, type: "module",
    dependencies: installed(declared.dependencies),
    devDependencies: { ...installed(declared.devDependencies), ...Object.fromEntries(builtIns.flatMap(plugin => plugin.contract === undefined ? [] : [["@" + plugin.id + "-contract", "file:" + plugin.contract]])), typescript: "catalog:",
      "@extension-foundation/kit": archives["@extension-foundation/kit"] },
  }));
  await cp(join(repository, "patches"), join(app, "patches"), { recursive: true });
  await workspaceFile(app, archives, ["patchedDependencies"]);
  await writeFile(join(app, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false,
      noEmit: true, allowImportingTsExtensions: true,
    },
    include: ["src"],
  }));
}

/** The application must not reach the repository, neither through a package nor through a path. */
async function isolated(app: string): Promise<void> {
  const inside = (await realpath(repository)) + sep;
  for (const name of Object.keys(packed)) {
    const found = await realpath(join(app, "node_modules", name));
    if (found.startsWith(inside)) throw new Error(name + " resolves inside the repository: " + found);
  }
  for (const file of await readdir(join(app, "src"), { recursive: true })) {
    if (file.endsWith(".ts") && (await readFile(join(app, "src", file), "utf8")).includes("../../packages")) {
      throw new Error(file + " imports a package by a path");
    }
  }
}

export async function installNotes(options: { readonly desktop?: boolean; readonly migration?: boolean; readonly copyFixture?: boolean } = {}): Promise<Installation> {
  const work = await mkdtemp(join(tmpdir(), "ef-notes-install-"));
  const dispose = () => rm(work, { recursive: true, force: true });
  try {
    const archives = await pack(work);
    const { plugins, extra, desktop } = await buildPlugins(join(work, "plugins"), archives, options.desktop, options.migration, options.copyFixture);
    const builtIns = options.desktop ? [...plugins, ...desktop] : [];
    const app = join(work, "app");
    await mkdir(app);
    await copyApplication(app, archives, builtIns);
    if (options.desktop) await materializeBuiltIns(app, builtIns);
    await pnpm(installFlags, app);
    await isolated(app);
    if (options.migration) {
      const specifier = archives["@extension-foundation/host"];
      if (specifier === undefined || !specifier.startsWith("file:")) throw new Error("host archive missing");
      const archive = await readFile(specifier.slice(5));
      const relative = "dist/features/calls/application/use-cases/run-call.js";
      const built = await readFile(join(repository, "packages/host", relative));
      const packed = execFileSync("tar", ["-xzOf", specifier.slice(5), "package/" + relative]);
      const installed = await readFile(join(app, "node_modules/@extension-foundation/host", relative));
      const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
      if (!built.includes("prepareWait") || hash(built) !== hash(packed) || hash(built) !== hash(installed)) {
        throw new Error("installed Host differs from the built queue-aware archive");
      }
      process.stderr.write(JSON.stringify({ phase: "host-archive", archiveSha256: hash(archive), runCallSha256: hash(built) }) + "\n");
    }
    await run([join(app, "node_modules/typescript/bin/tsc"), "--project", "tsconfig.json", "--pretty", "false"], app);
    if (options.desktop) await run([join(app, "desktop/build.ts")], app);
    return { app, plugins, extra, dispose, ...(options.desktop ? { desktop: { entry: join(app, "desktop/out/main.js"), node: process.execPath, plugins: desktop } } : {}) };
  } catch (error) {
    await dispose();
    throw error;
  }
}
