import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { parse as parseYaml } from "yaml";

const sourcePolicyPath = "architecture/foundation/source-dependencies.yaml";
const executor = createProcessExecutor(createNodeProcessAdapter());
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function object(value: unknown, label: string): Record<string, unknown> {
  if (!isObject(value)) {
    throw new Error(`${label} must be a record`);
  }
  return value;
}

function relativePath(value: unknown, label: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/u.test(value) ||
      value.split("/").some(part => part === "." || part === ".." || part === "node_modules")) {
    throw new Error(`${label} must be a closed repository-relative source path`);
  }
  return value;
}

function dependencyPatchPath(value: unknown): string {
  // pnpm patch filenames may contain package scopes and versions. This does not
  // widen the source roster or permit an installed dependency tree as an input.
  if (typeof value !== "string" || !/^[A-Za-z0-9_@+.-]+(?:\/[A-Za-z0-9_@+.-]+)*\.patch$/u.test(value) ||
      value.split("/").some(part => part === "." || part === ".." || part === "node_modules")) {
    throw new Error("dependency patch must be a closed repository-relative .patch file");
  }
  return value;
}

function paths(value: unknown, label: string): readonly string[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error(`${label} must contain paths`);
  return value.map((path: unknown) => relativePath(path, label));
}

/** Workspace overrides that pin a dependency to a repository archive must travel with the fixture. */
function archiveOverrides(value: unknown): readonly string[] {
  if (value === undefined) return [];
  return Object.values(object(value, "pnpm workspace overrides"))
    .filter((specifier): specifier is string => typeof specifier === "string" && specifier.startsWith("file:"))
    .map(specifier => relativePath(specifier.slice("file:".length), "declared archive override"));
}

async function copySelected(
  repositoryRoot: string,
  destinationRoot: string,
  path: string,
  copied: Set<string>,
  patch = false,
): Promise<void> {
  if (patch) dependencyPatchPath(path);
  else relativePath(path, "selected source");
  if (copied.has(path)) return;
  const parts = path.split("/");
  for (let length = 1; length < parts.length; length += 1) {
    const ancestor = await lstat(join(repositoryRoot, ...parts.slice(0, length)));
    if (!ancestor.isDirectory() || ancestor.isSymbolicLink()) {
      throw new Error(`selected source has a non-directory or symlink ancestor: ${path}`);
    }
  }
  const source = join(repositoryRoot, path);
  const destination = join(destinationRoot, path);
  const details = await lstat(source);
  if (details.isSymbolicLink() || (!details.isFile() && !details.isDirectory()) ||
      (patch && !details.isFile())) {
    throw new Error(`selected source is not a regular file or directory: ${path}`);
  }
  if (details.isDirectory()) {
    await mkdir(destination, { recursive: true });
    copied.add(path);
    for (const child of (await readdir(source)).sort()) {
      // Installation output is reconstructed below, never copied or followed.
      // An explicitly selected node_modules path still fails relativePath.
      if (child === "node_modules") continue;
      await copySelected(repositoryRoot, destinationRoot, `${path}/${child}`, copied);
    }
  } else {
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(source, destination);
    copied.add(path);
  }
}

async function installDependencies(repositoryRoot: string, destination: string, packageManager: unknown): Promise<void> {
  if (typeof packageManager !== "string" || !/^pnpm@\d+\.\d+\.\d+$/u.test(packageManager)) {
    throw new Error("source fixture requires an exact pnpm packageManager pin");
  }
  const executable = process.env["npm_execpath"];
  if (executable === undefined || !isAbsolute(executable)) {
    throw new Error("run source-boundary controls through the repository's pinned pnpm");
  }
  const run = async (args: readonly string[], cwd = destination): Promise<string> => {
    const result = await executor.run({ command: process.execPath, args: [executable, ...args],
      cwd, timeoutMs: 120_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 });
    if (result.exitCode !== 0 || result.signal !== null) {
      throw new Error(`isolated source fixture pnpm ${args[0]} failed: ${result.stderr}\n${result.stdout}`);
    }
    return result.stdout;
  };
  if (`pnpm@${(await run(["--version"])).trim()}` !== packageManager) {
    throw new Error("source fixture pnpm does not match the repository's packageManager pin");
  }
  // The temporary fixture may live on another volume with a different default store.
  const store = (await run(["store", "path", "--silent"], repositoryRoot)).trim();
  if (!isAbsolute(store) || /[\r\n]/u.test(store)) throw new Error("source fixture pnpm store path must be absolute");
  await run(["install", "--store-dir", store, "--offline", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile",
    "--strict-peer-dependencies"]);
}

/** Copy actual governed sources, then reconstruct their locked dependency closure. */
export async function createSourceBoundaryFixture(repositoryRoot: string): Promise<string> {
  if (!isAbsolute(repositoryRoot)) throw new Error("source repository must be absolute");
  const root = await realpath(repositoryRoot);
  const policy = object(parseYaml(await readFile(join(root, sourcePolicyPath), "utf8")), "source policy");
  if (policy.schemaVersion !== 3) throw new Error("source fixture requires the adopted v3 policy");
  const workspace = object(policy.workspace, "source workspace");
  if (workspace.kind !== "pnpm") throw new Error("source fixture requires the declared pnpm workspace");
  const workspacePath = relativePath(workspace.manifest, "workspace manifest");
  const pnpmWorkspace = object(parseYaml(await readFile(join(root, workspacePath), "utf8")), "pnpm workspace");
  const patches = pnpmWorkspace.patchedDependencies === undefined ? []
    : Object.values(object(pnpmWorkspace.patchedDependencies, "pnpm dependency patches")).map(dependencyPatchPath);
  const inputs = [
    sourcePolicyPath,
    "foundation.config.yaml",
    "package.json",
    workspacePath,
    ".npmrc",
    "pnpm-lock.yaml",
    ...archiveOverrides(pnpmWorkspace.overrides),
    ...paths(policy.governedRoots, "governed roots"),
    ...paths(policy.packageRoots, "package roots").map(path => `${path}/package.json`),
  ];
  const destination = await mkdtemp(join(tmpdir(), "extension-policy-boundary-"));
  try {
    const copied = new Set<string>();
    // Every selected source is retained, including explicitly governed dist files.
    for (const path of inputs) await copySelected(root, destination, path, copied);
    for (const path of patches) await copySelected(root, destination, path, copied, true);
    const manifest = object(JSON.parse(await readFile(join(destination, "package.json"), "utf8")), "root manifest");
    await installDependencies(root, destination, manifest.packageManager);
    return destination;
  } catch (error) {
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
}
