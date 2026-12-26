// The release manifest (release.json) of the packed archives, and the comparison
// of two directories of archives. Reads files only; it never packs and never publishes.
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { qualificationRepository, releasedPackages, type ReleasedPackage } from "../../checks/plugin-qualification/qualification-profile.ts";
import { publishedPeerRanges } from "../../checks/plugin-qualification/core-peer.ts";

export interface ReleasePackage {
  readonly name: string;
  readonly version: string;
  readonly file: string;
  readonly size: number;
  readonly sha256: string;
  readonly integrity: string;
}

export interface ReleaseManifest {
  readonly schemaVersion: 1;
  readonly repository: string;
  readonly source: string;
  /** The highest package version; a release needs all of them equal to it. */
  readonly version: string;
  readonly node: string;
  readonly pnpm: string;
  readonly packages: readonly ReleasePackage[];
}

export const repositoryRoot = new URL("../../../", import.meta.url);
export const manifestFile = "release.json";
const executor = createProcessExecutor(createNodeProcessAdapter());

export function fail(message: string): never {
  throw new Error(`npm-release: ${message}`);
}

export function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`${label} must be a JSON object`);
  return value as Record<string, unknown>;
}

export function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function serializeManifest(manifest: ReleaseManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function archiveName(name: string, version: string): string {
  return `${name.slice(1).replace("/", "-")}-${version}.tgz`;
}

function highest(versions: readonly string[]): string {
  const parts = (version: string): number[] => version.split(".").map(Number);
  return versions.toSorted((left, right) => {
    const [a, b] = [parts(left), parts(right)];
    return a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
  }).at(-1)!;
}

async function packedManifest(directory: string, file: string): Promise<Record<string, unknown>> {
  const unpacked = await executor.run({ command: "tar", args: ["-xOzf", join(directory, file), "package/package.json"], cwd: directory,
    timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
  if (unpacked.exitCode !== 0 || unpacked.signal !== null) fail(`${file} manifest extraction failed`);
  return record(JSON.parse(unpacked.stdout), `${file} manifest`);
}

/** Ranges a released package must use for these peers, when it declares them. */
const requiredPeerRanges = new Map<string, string>(Object.entries(publishedPeerRanges));
const exactVersion = /^[\s=v]*\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?\s*$/u;

/** An exact or narrower peer would force applications onto one version of their own library. */
function checkPeers(packed: Record<string, unknown>, file: string): void {
  for (const [peer, range] of Object.entries(record(packed["peerDependencies"] ?? {}, `${file} peerDependencies`))) {
    const required = requiredPeerRanges.get(peer);
    if (typeof range !== "string" || exactVersion.test(range) || (required !== undefined && range !== required)) {
      fail(`${file} must not publish the peer ${peer}@${String(range)}${required === undefined ? "" : `, expected ${required}`}`);
    }
  }
}

function checkIdentity(packed: Record<string, unknown>, selected: ReleasedPackage, version: string, file: string): void {
  const repository = record(packed["repository"], `${file} repository`);
  if (packed["name"] !== selected.name || packed["version"] !== version || Object.hasOwn(packed, "private")
      || repository["url"] !== `git+https://github.com/${qualificationRepository}.git` || repository["directory"] !== selected.packageRoot) {
    fail(`${file} does not carry the source package identity ${selected.name}@${version}`);
  }
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    for (const [dependency, range] of Object.entries(record(packed[field] ?? {}, `${file} ${field}`))) {
      if (typeof range !== "string" || range.startsWith("workspace:") || range.startsWith("catalog:")) {
        fail(`${file} keeps an unresolved dependency ${dependency}@${String(range)}`);
      }
    }
  }
}

async function releasePackage(directory: string, selected: ReleasedPackage, root: URL): Promise<ReleasePackage> {
  const source = record(JSON.parse(await readFile(new URL(`${selected.packageRoot}/package.json`, root), "utf8")), selected.packageRoot);
  const version = source["version"];
  if (typeof version !== "string" || source["name"] !== selected.name) fail(`${selected.packageRoot} does not match the catalog`);
  const file = archiveName(selected.name, version);
  const archive = join(directory, file);
  const status = await lstat(archive).catch(() => fail(`${selected.name}: the archive ${file} is missing`));
  if (!status.isFile()) fail(`${file} is not a regular file`);
  if (status.size > 100 * 1024 * 1024) fail(`${file} exceeds 100 MiB`);
  const bytes = await readFile(archive);
  checkIdentity(await packedManifest(directory, file), selected, version, file);
  return { name: selected.name, version, file, size: bytes.length, sha256: sha256Of(bytes),
    integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}` };
}

export async function buildManifest(dir: string, source: string, root: URL = repositoryRoot): Promise<ReleaseManifest> {
  if (!/^[0-9a-f]{40}$/u.test(source)) fail("the source must be an exact commit");
  const packages: ReleasePackage[] = [];
  for (const selected of releasedPackages(root)) packages.push(await releasePackage(dir, selected, root));
  const listed = new Set([manifestFile, ...packages.map(item => item.file)]);
  const extra = (await readdir(dir)).filter(name => !listed.has(name));
  if (extra.length > 0) fail(`the directory holds files that are not released packages: ${extra.join(", ")}`);
  const packageManager = record(JSON.parse(await readFile(new URL("package.json", root), "utf8")), "package.json")["packageManager"];
  if (typeof packageManager !== "string" || !packageManager.startsWith("pnpm@")) fail("packageManager must pin pnpm");
  return { schemaVersion: 1, repository: qualificationRepository, source, version: highest(packages.map(item => item.version)),
    node: (await readFile(new URL(".node-version", root), "utf8")).trim(), pnpm: packageManager.slice("pnpm@".length), packages };
}

/** The publish gate: packing and testing accept any peer, publication does not. */
export async function checkPublishablePeers(directory: string, manifest: ReleaseManifest): Promise<void> {
  for (const item of manifest.packages) checkPeers(await packedManifest(directory, item.file), item.file);
}

/** Names of the files that differ, are missing or are extra. */
export function compareArchives(recordedDir: string, rebuiltDir: string): readonly string[] {
  const recorded = new Set(readdirSync(recordedDir));
  const rebuilt = new Set(readdirSync(rebuiltDir));
  return [...new Set([...recorded, ...rebuilt])].sort().filter(name => !recorded.has(name) || !rebuilt.has(name)
    || !readFileSync(join(recordedDir, name)).equals(readFileSync(join(rebuiltDir, name))));
}

export function rootPath(root: URL): string {
  return fileURLToPath(root);
}
