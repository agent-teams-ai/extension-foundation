// Temporary builder of the three fixture plugins; the author tool of the kit replaces it.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describePlugin } from "@extension-foundation/core";
import type { BuiltView, Manifest, Plugin } from "@extension-foundation/core";
import { generateContract, packArchive } from "@extension-foundation/kit";
import { build, type BuildOptions, type Plugin as EsbuildPlugin } from "esbuild";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";

export const repository = fileURLToPath(new URL("../../../", import.meta.url));
const executor = createProcessExecutor(createNodeProcessAdapter());

export interface BuiltPlugin {
  readonly id: string;
  readonly manifest: Manifest;
  readonly archive: string;
}

async function execute(command: string, args: readonly string[], cwd: string): Promise<void> {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
  const result = await executor.run({ command, args: [...args], cwd, environment, timeoutMs: 300_000,
    strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 });
  if (result.exitCode !== 0) throw new Error(`${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
}
/** Runs a script with this Node. */
export const run = (args: readonly string[], cwd: string): Promise<void> => execute(process.execPath, args, cwd);
/** The pnpm that runs this process, or the one on `PATH`. */
export function pnpm(args: readonly string[], cwd: string): Promise<void> {
  const own = process.env["npm_execpath"];
  if (own !== undefined) return run([own, ...args], cwd);
  // Windows has only a `pnpm.cmd` shim on `PATH`, which needs the command processor.
  return process.platform === "win32" ? execute("cmd.exe", ["/d", "/c", "pnpm", ...args], cwd)
    : execute("pnpm", args, cwd);
}

/**
 * The `pnpm-workspace.yaml` of a temporary folder outside the repository: the catalog of the
 * repository, the archives in place of the workspace packages and the named blocks of the repository.
 */
export async function workspaceFile(folder: string, archives: Readonly<Record<string, string>>,
  blocks: readonly string[] = []): Promise<void> {
  const own = await readFile(join(repository, "pnpm-workspace.yaml"), "utf8");
  const block = (name: string): string => {
    const found = new RegExp(`^${name}:\\n(?: .*\\n|\\n)+`, "mu").exec(own)?.[0];
    if (found === undefined) throw new Error("no block " + name + " in pnpm-workspace.yaml");
    return found;
  };
  const overrides = Object.entries(archives)
    .map(([name, specifier]) => `  ${JSON.stringify(name)}: ${JSON.stringify(specifier)}\n`).join("");
  await writeFile(join(folder, "pnpm-workspace.yaml"), "minimumReleaseAge: 0\noverrides:\n" + overrides +
    ["catalog", ...blocks].map(block).join(""));
}

const plugins = [
  { owner: "acme", name: "projects", title: "Projects" },
  { owner: "bob", name: "history", title: "History" },
  { owner: "carol", name: "rules", title: "Rules" },
];

const sha256 = (content: string | Uint8Array): string => createHash("sha256").update(content).digest("hex");

const compilerOptions = {
  target: "ES2024", module: "preserve", moduleResolution: "bundler", lib: ["ES2024", "DOM"], types: [],
  jsx: "react-jsx", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
  skipLibCheck: false, noEmit: true,
};

/** One folder for all plugins, with the packed `core`, the application contract and no source yet. */
async function prepare(folder: string, archives: Readonly<Record<string, string>>): Promise<void> {
  await mkdir(folder, { recursive: true });
  const dependency = (name: string): string => {
    const specifier = archives[name];
    if (specifier === undefined) throw new Error("no archive of " + name);
    return specifier;
  };
  await writeFile(join(folder, "package.json"), JSON.stringify({
    name: "notes-plugins-build", private: true, type: "module",
    dependencies: {
      "@extension-foundation/core": dependency("@extension-foundation/core"),
      "@notes/app-contract": dependency("@notes/app-contract"),
      typebox: "catalog:", react: "catalog:",
    },
    devDependencies: { "@types/react": "catalog:", typescript: "catalog:" },
  }));
  await writeFile(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["src"] }));
  await workspaceFile(folder, archives);
  await pnpm(["install", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies",
    "--prefer-offline"], folder);
}

const mark = "notesFile";

/** Turns `() => import("./x")` into a loader that carries `./x` and loads nothing. */
const markedLoaders: EsbuildPlugin = {
  name: "marked-loaders",
  setup({ onLoad }) {
    onLoad({ filter: /[\\/]plugin\.ts$/ }, async ({ path }) => ({
      loader: "ts",
      contents: (await readFile(path, "utf8")).replaceAll(/\(\)\s*=>\s*import\("(\.\/[^"]+)"\)/gu,
        `Object.assign(() => Promise.reject(new Error("not loaded")), { ${mark}: "$1" })`),
    }));
  },
};

const bundled: BuildOptions = {
  bundle: true, format: "esm", platform: "neutral", mainFields: ["module", "main"], write: false,
  jsx: "automatic", define: { "process.env.NODE_ENV": "\"production\"" }, logLevel: "silent",
};

async function bundle(options: BuildOptions): Promise<Uint8Array> {
  const output = (await build({ ...bundled, ...options })).outputFiles?.[0];
  if (output === undefined) throw new Error("esbuild wrote no file");
  return output.contents;
}

interface Described {
  readonly plugin: Plugin;
  readonly definitions: readonly (readonly [string, unknown])[];
}

/** `plugin.ts` with the exports of `contract.ts` and `state.ts`, where they exist. */
async function described(source: string, out: string): Promise<Described> {
  const modules: string[] = [];
  for (const name of ["contract", "state"]) {
    if (await readFile(join(source, name + ".ts")).then(() => true, () => false)) modules.push(name);
  }
  const contents = [
    "import plugin from \"./plugin\";",
    ...modules.map(name => `import * as ${name} from "./${name}";`),
    "export { plugin };",
    `export const definitions = [${modules.map(name => `...Object.entries(${name})`).join(", ")}];`,
  ].join("\n");
  const file = join(out, "description.mjs");
  await writeFile(file, await bundle({ stdin: { contents, resolveDir: source, loader: "ts" },
    plugins: [markedLoaders] }));
  return await import(pathToFileURL(file).href) as Described;
}

interface Output { readonly path: string; readonly purpose: "logic" | "view"; readonly source: string }
type Loader = () => Promise<unknown>;

/** One built file for each loader of a contribution, by the path the manifest names. */
function outputs(plugin: Plugin): ReadonlyMap<Loader, Output> {
  const found = new Map<Loader, Output>();
  const add = (load: Loader, path: string, purpose: Output["purpose"]): void => {
    const source: unknown = Object.getOwnPropertyDescriptor(load, mark)?.value;
    if (typeof source === "string") found.set(load, { path, purpose, source });
  };
  for (const { name, load, views = [] } of plugin.contributes) {
    if (load !== undefined) add(load, `logic/${name}.js`, "logic");
    for (const [index, view] of views.entries()) add(view.load, `views/${name}.${index + 1}.web.js`, "view");
  }
  return found;
}

interface Built {
  readonly folder: string;
  readonly installed: readonly { readonly plugin: string; readonly version: string }[];
}

async function manifestOf({ folder, installed }: Built, title: string, described_: Described,
  files: ReadonlyMap<Loader, Output>, contents: ReadonlyMap<string, Uint8Array>): Promise<Manifest> {
  const core = JSON.parse(await readFile(join(folder, "node_modules/@extension-foundation/core/package.json"),
    "utf8")) as { readonly version: string };
  const viewOf = (load: Loader): BuiltView | undefined => {
    const web = files.get(load)?.path;
    return web === undefined ? undefined : { web, html: false };
  };
  const result = describePlugin({
    ...described_, installed, environment: [],
    identity: { version: "1.0.0", title, builtWith: core.version },
    fileOf: load => files.get(load)?.path, viewOf,
    files: [...files.values()].map(({ path, purpose }) => {
      const bytes = contents.get(path) ?? new Uint8Array();
      return { path, purpose, size: bytes.length, digest: "sha256:" + sha256(bytes) };
    }),
    sha256,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.manifest;
}

async function writeContract(folder: string, id: string, manifest: Manifest): Promise<void> {
  const contract = join(folder, "node_modules", "@" + id + "-contract");
  await mkdir(contract, { recursive: true });
  for (const [path, bytes] of generateContract(manifest)) await writeFile(join(contract, path), bytes);
}

/** Checks the types, builds, describes and packs one plugin from a copy of its sources alone. */
async function buildPlugin(built: Built, plugin: (typeof plugins)[number]): Promise<BuiltPlugin> {
  const { folder } = built;
  const id = `${plugin.owner}/${plugin.name}`;
  const source = join(folder, "src");
  await rm(source, { recursive: true, force: true });
  await cp(join(repository, "fixtures/plugins", `${plugin.owner}-${plugin.name}`), source, { recursive: true });
  await run([join(folder, "node_modules/typescript/bin/tsc"), "--project", "tsconfig.json", "--pretty", "false"],
    folder);
  const out = join(folder, "out", plugin.owner);
  await mkdir(out, { recursive: true });
  const description = await described(source, out);
  const files = outputs(description.plugin);
  const contents = new Map<string, Uint8Array>();
  for (const { path, source: entry } of files.values()) {
    contents.set(path, await bundle({ entryPoints: [entry], absWorkingDir: source }));
  }
  const manifest = await manifestOf(built, plugin.title, description, files, contents);
  const archive = join(out, `${plugin.owner}-${plugin.name}-${manifest.version}.tgz`);
  await writeFile(archive, await packArchive({ manifest, files: contents }));
  await writeContract(folder, id, manifest);
  return { id, manifest, archive };
}

/**
 * Builds the chain in the order of its dependencies inside `folder`, outside the repository.
 * A later plugin sees the contract packages of the earlier ones, never their sources.
 */
export async function buildPlugins(folder: string,
  archives: Readonly<Record<string, string>>): Promise<readonly BuiltPlugin[]> {
  await prepare(folder, archives);
  const built: BuiltPlugin[] = [];
  for (const plugin of plugins) {
    const installed = built.map(({ id, manifest }) => ({ plugin: id, version: manifest.version }));
    built.push(await buildPlugin({ folder, installed }, plugin));
  }
  return built;
}
