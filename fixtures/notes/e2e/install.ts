import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { buildPlugins, installFlags, pnpm, repository, run, workspaceFile, type BuiltPlugin } from "./build-plugins.ts";

export interface Installation {
  /** The application, installed from archives only. */
  readonly app: string;
  readonly plugins: readonly BuiltPlugin[];
  /** `dave/sender`, `eve/hostile`, `eve/leak` and `dave/sender` 2.0.0. */
  readonly extra: readonly BuiltPlugin[];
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

async function copyApplication(app: string, archives: Readonly<Record<string, string>>): Promise<void> {
  const source = join(repository, "fixtures/notes");
  await cp(join(source, "src"), join(app, "src"), { recursive: true });
  const declared = JSON.parse(await readFile(join(source, "package.json"), "utf8")) as PackageFile;
  const installed = (dependencies: Readonly<Record<string, string>>) => Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => [name, range === "workspace:*" ? archives[name] : range]));
  await writeFile(join(app, "package.json"), JSON.stringify({
    name: "notes-installed", private: true, type: "module",
    dependencies: installed(declared.dependencies),
    devDependencies: { ...installed(declared.devDependencies), typescript: "catalog:",
      "@extension-foundation/kit": archives["@extension-foundation/kit"] },
  }));
  await cp(join(repository, "patches"), join(app, "patches"), { recursive: true });
  await workspaceFile(app, archives, ["patchedDependencies"]);
  await writeFile(join(app, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024", "DOM"], types: ["node"],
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

export async function installNotes(): Promise<Installation> {
  const work = await mkdtemp(join(tmpdir(), "ef-notes-install-"));
  const dispose = () => rm(work, { recursive: true, force: true });
  try {
    const archives = await pack(work);
    const { plugins, extra } = await buildPlugins(join(work, "plugins"), archives);
    const app = join(work, "app");
    await mkdir(app);
    await copyApplication(app, archives);
    await pnpm(installFlags, app);
    await isolated(app);
    await run([join(app, "node_modules/typescript/bin/tsc"), "--project", "tsconfig.json", "--pretty", "false"], app);
    return { app, plugins, extra, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}
