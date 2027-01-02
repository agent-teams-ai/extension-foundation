// Builds the fixture plugins as an author does: each in a folder of its own, with the installed command.
import { cp, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { dataPlan, packageDigest, readManifest } from "@extension-foundation/core";
import type { Manifest } from "@extension-foundation/core";
import { createHash } from "node:crypto";

export const repository = fileURLToPath(new URL("../../../", import.meta.url));
export const installFlags = ["install", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies",
  "--prefer-offline"];
const executor = createProcessExecutor(createNodeProcessAdapter());

export interface BuiltPlugin {
  readonly id: string;
  readonly archive: string;
  /** As the archive states it. */
  readonly manifest: Manifest;
  readonly digest: string;
  readonly source: string;
  readonly sourceFiles: readonly { readonly path: string; readonly digest: string }[];
  readonly contract?: string;
}

async function execute(command: string, args: readonly string[], cwd: string): Promise<string> {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
  const result = await executor.run({ command, args: [...args], cwd, environment, timeoutMs: 300_000,
    strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 });
  if (result.exitCode !== 0) throw new Error(`${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

/** Runs a script with this Node and gives what it printed. */
export const run = (args: readonly string[], cwd: string): Promise<string> => execute(process.execPath, args, cwd);

/** The pnpm that runs this process, or the one on `PATH`. */
export function pnpm(args: readonly string[], cwd: string): Promise<string> {
  const own = process.env["npm_execpath"];
  if (own !== undefined) return run([own, ...args], cwd);
  // Windows has only a `pnpm.cmd` shim on `PATH`, which needs the command processor.
  return process.platform === "win32" ? execute("cmd.exe", ["/d", "/c", "pnpm", ...args], cwd)
    : execute("pnpm", args, cwd);
}

/** A top-level block of a `pnpm-workspace.yaml`; a Windows checkout gives the file CRLF line ends. */
export function workspaceBlock(yaml: string, name: string): string {
  const found = new RegExp(`^${name}:\\n(?: .*\\n|\\n)+`, "mu").exec(yaml.replaceAll("\r\n", "\n"))?.[0];
  if (found === undefined) throw new Error("no block " + name + " in pnpm-workspace.yaml");
  return found;
}

/**
 * The `pnpm-workspace.yaml` of a temporary folder outside the repository: the catalog of the
 * repository, the archives in place of the workspace packages and the named blocks of the repository.
 */
export async function workspaceFile(folder: string, archives: Readonly<Record<string, string>>,
  blocks: readonly string[] = []): Promise<void> {
  const own = await readFile(join(repository, "pnpm-workspace.yaml"), "utf8");
  const overrides = Object.entries(archives)
    .map(([name, specifier]) => `  ${JSON.stringify(name)}: ${JSON.stringify(specifier)}\n`).join("");
  await writeFile(join(folder, "pnpm-workspace.yaml"), "minimumReleaseAge: 0\noverrides:\n" + overrides +
    ["catalog", ...blocks].map((name) => workspaceBlock(own, name)).join(""));
}

export interface Fixture {
  readonly id: string;
  /** "1.0.0" when absent. */
  readonly version?: string;
  readonly title: string;
  readonly view: boolean;
  /** Desktop rollback fixture: an authored ordinary state addition makes a real copy plan. */
  readonly addedOrdinaryState?: true;
  readonly versionedStatus?: true;
  readonly sourceFolder?: string;
}

// The order of their dependencies: a later plugin sees the contract packages of the earlier ones.
export const fixtures: readonly Fixture[] = [
  { id: "acme/projects", title: "Projects", view: true },
  { id: "bob/history", title: "History", view: true },
  { id: "carol/rules", title: "Rules", view: false },
];
/** The plugins of the permission scenarios; "dave/sender" also as another archive of the same ID. */
export const extraFixtures: readonly Fixture[] = [
  { id: "dave/sender", title: "Sender", view: false },
  { id: "eve/hostile", title: "Hostile", view: false },
  { id: "eve/leak", title: "Leak", view: false },
  { id: "dave/sender", title: "Sender", view: false, version: "2.0.0" },
];

const compilerOptions = {
  target: "ES2024", module: "preserve", moduleResolution: "bundler", lib: ["ES2024", "DOM"], types: [],
  jsx: "react-jsx", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
  skipLibCheck: false, noEmit: true,
};

interface Answer {
  readonly ok: boolean;
  readonly file?: string;
  readonly contract?: string;
  readonly digest?: string;
}

/** A copy of the sources of one plugin, installed with nothing but archives and the registry. */
async function prepare(folder: string, { id, title, view, version: own = "1.0.0", addedOrdinaryState, versionedStatus, sourceFolder }: Fixture,
  archives: Readonly<Record<string, string>>, i8b = false): Promise<void> {
  // A workspace author package may already be installed. Copy only its sources;
  // every dependency below must come from the real archive/registry installation.
  await cp(join(repository, "fixtures/plugins", sourceFolder ?? id.replace("/", "-")), folder, {
    recursive: true, filter: source => basename(source) !== "node_modules",
  });
  if (i8b && id === "hana/desk") {
    await cp(join(repository, "fixtures/notes/e2e/desktop-w1-author-view.txt"), join(folder, "i8b-view.tsx"));
    const plugin = join(folder, "plugin.ts");
    const source = await readFile(plugin, "utf8");
    const original = 'view: () => import("./view")';
    if (source.split(original).length !== 2) throw new Error("i8b-desk-view-required");
    await writeFile(plugin, source.replace(original, 'view: () => import("./i8b-view")'));
  }
  if (addedOrdinaryState) {
    if (id !== "dave/sender" || own !== "3.0.0") throw new Error("unexpected-rollback-fixture");
    const contract = join(folder, "contract.ts");
    await writeFile(contract, (await readFile(contract, "utf8")) + '\nexport const rollbackState = defineState("dave/sender/rollback-state", { value: Type.String(), initial: "" })\n');
    const source = await readFile(join(folder, "plugin.ts"), "utf8");
    if (!source.includes("export default definePlugin({")) throw new Error("rollback-fixture-entry-required");
    const logic = sourceFolder === "dave-sender-long"
      ? source.replace("logic: defineLogic({ sent })", "logic: defineLogic({ sent, rollbackState })")
      : 'import { defineLogic as rollbackLogic } from "@extension-foundation/core";\n' + source.replace("export default definePlugin({", "export default definePlugin({\n  logic: rollbackLogic({ rollbackState }),");
    await writeFile(join(folder, "plugin.ts"), 'import { rollbackState } from "./contract";\n' + logic);
  }
  if (versionedStatus) await writeFile(join(folder, "status.ts"), "export async function run() { return { ok: false } }\n");
  // A view needs a written lower bound of React, which "catalog:" does not give.
  const catalog = await readFile(join(repository, "pnpm-workspace.yaml"), "utf8");
  const version = (name: string): string => new RegExp(`^  "?${name}"?: (.+)$`, "mu").exec(catalog)?.[1] ?? "catalog:";
  const react = view
    ? { react: version("react"), "react-dom": version("react-dom"), "@types/react": "catalog:" }
    : {};
  await writeFile(join(folder, "package.json"), JSON.stringify({
    name: "@" + id, displayName: title, version: own, private: true, type: "module",
    devDependencies: { ...archives, ...react, typebox: "catalog:", typescript: "catalog:" },
  }));
  await writeFile(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["*.ts", "*.tsx"] }));
  await workspaceFile(folder, archives);
  await pnpm(installFlags, folder);
  const inside = (await realpath(repository)) + sep;
  for (const name of Object.keys(archives)) {
    const installed = await realpath(join(folder, "node_modules", name));
    if (installed.startsWith(inside)) throw new Error(name + " resolves inside the repository: " + installed);
  }
}

/** `extension-kit pack` of the installed kit; `run` expects the exit code 0. */
async function pack(folder: string, out: string): Promise<Answer> {
  const command = join(folder, "node_modules/@extension-foundation/kit/dist/cli.js");
  const answer = JSON.parse(await run([command, "pack", "--trust-project", "--out", out, "--json"], folder)) as Answer;
  if (!answer.ok) throw new Error(JSON.stringify(answer));
  return answer;
}

/** Builds the chain inside `work`, outside the repository; no plugin sees the sources of another. */
export async function buildPlugins(work: string,
  archives: Readonly<Record<string, string>>, desktop = false, migration = false, copyFixture = false, i8b = false): Promise<{ plugins: readonly BuiltPlugin[]; extra: readonly BuiltPlugin[]; desktop: readonly BuiltPlugin[] }> {
  const needed = ["@extension-foundation/core", "@extension-foundation/kit", "@notes/app-contract"];
  const installed: Record<string, string> = Object.fromEntries(needed.map((name) => [name, archives[name] ?? ""]));
  const built: BuiltPlugin[] = [];
  const migrationFixtures: readonly Fixture[] = migration ? [
    { id: "ivy/counter", title: "Counter", view: false, sourceFolder: "ivy-counter-v1" },
    { id: "ivy/counter", title: "Counter", view: false, version: "2.0.0", sourceFolder: "ivy-counter-v2" },
    { id: "ivy/ledger", title: "Ledger", view: false, sourceFolder: "ivy-ledger-v1" },
    { id: "ivy/ledger", title: "Ledger", view: false, version: "2.0.0", sourceFolder: "ivy-ledger-v2" },
  ] : [];
  const copyFixtures: readonly Fixture[] = copyFixture ? [{ id: "dave/sender", title: "Sender copy", version: "3.0.0", view: false, addedOrdinaryState: true, versionedStatus: true, sourceFolder: "dave-sender-long" }] : [];
  const desktopFixtures: readonly Fixture[] = desktop ? [{ id: "hana/desk", title: "Desk", view: true },
    { id: "dave/sender", title: "Sender with ordinary state", version: "3.0.0", view: false, addedOrdinaryState: true }] : [];
  const extras = extraFixtures.map(fixture => copyFixture && fixture.id === "dave/sender" ? { ...fixture, sourceFolder: "dave-sender-long" } : fixture);
  for (const fixture of [...fixtures, ...extras, ...migrationFixtures, ...copyFixtures, ...desktopFixtures]) {
    const variant = fixture.sourceFolder === "dave-sender-long" && fixture.version === "3.0.0" ? "-long" : "";
    const folder = join(work, fixture.id.replace("/", "-") + "-" + (fixture.version ?? "1.0.0") + variant);
    await mkdir(folder, { recursive: true });
    await prepare(folder, fixture, installed, i8b);
    const sourceFiles = await Promise.all((await readdir(folder)).filter(file => /\.(?:ts|tsx)$/u.test(file)).sort().map(async path => ({
      path, digest: createHash("sha256").update(await readFile(join(folder, path))).digest("hex"),
    })));
    const { file, contract, digest } = await pack(folder, join(work, "packed", (fixture.version ?? "1.0.0") + variant));
    if (file === undefined) throw new Error("no archive of " + fixture.id);
    // A relative name: some `tar` programs read `C:` in a path as a host.
    const manifest = await execute("tar", ["-xzOf", basename(file), "package/plugin.json"], dirname(file));
    const reading = readManifest(new TextEncoder().encode(manifest));
    if (!reading.ok) throw new Error("packed manifest was refused");
    if (fixture.addedOrdinaryState) {
      const prior = built.find(item => item.id === fixture.id && item.manifest.version === "1.0.0");
      if (prior === undefined) { throw new Error("rollback-fixture-prior-required"); }
      const priorReading = readManifest(new TextEncoder().encode(await execute("tar", ["-xzOf", basename(prior.archive), "package/plugin.json"], dirname(prior.archive))));
      if (!priorReading.ok || dataPlan(priorReading.manifest, reading.manifest).set !== "copy") { throw new Error("rollback-fixture-copy-required"); }
    }
    const verified = packageDigest(reading.manifest, text => createHash("sha256").update(text).digest("hex"));
    if (digest !== verified) throw new Error("packed digest differs from its verified manifest");
    built.push({ id: fixture.id, archive: file, manifest: reading.manifest, digest: verified, source: folder, sourceFiles,
      ...(contract === undefined ? {} : { contract }) });
    if (contract !== undefined) installed["@" + fixture.id + "-contract"] ??= "file:" + contract;
  }
  const extraCount = extraFixtures.length + migrationFixtures.length + copyFixtures.length;
  return { plugins: built.slice(0, fixtures.length), extra: built.slice(fixtures.length, fixtures.length + extraCount), desktop: built.slice(fixtures.length + extraCount) };
}
