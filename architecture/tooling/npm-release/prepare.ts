// Chooses the bytes of a release and reads the npm registry state (ADR-0027).
// The tested archives, a clean rebuild and, on a retry, the assets of the
// GitHub Release must be equal. It never packs and never writes to a registry.
//
//   node architecture/tooling/npm-release/prepare.ts <tested-dir> <rebuilt-dir> <recorded-dir> <empty-output-dir>
//
// <recorded-dir> holds the downloaded assets of the GitHub Release of this
// version; it does not exist when there is no such release.
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { copyFile, lstat, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";
import { readManifest, readRecordedRelease } from "./record.ts";
import { releaseDecision, type PackageRegistryState, type ReleaseDecision } from "./release-decision.ts";
import { buildManifest, checkPublishablePeers, compareArchives, fail, repositoryRoot, rootPath, type ReleaseManifest } from "./release-manifest.ts";

export type RegistryState = Pick<PackageRegistryState, "packageExists" | "publishedIntegrity" | "latest">;

export interface PrepareInput {
  readonly tested: string;
  readonly rebuilt: string;
  readonly recorded: string;
  readonly output: string;
  readonly source: string;
  readonly eventName: string | undefined;
  readonly registry: (name: string, version: string) => Promise<RegistryState>;
  readonly root?: URL;
}

export interface PreparedRelease {
  readonly ready: boolean;
  readonly registered: boolean;
  /** A GitHub Release must be created for these bytes. */
  readonly record: boolean;
  /** A GitHub Release of this source exists or will be created. */
  readonly release: boolean;
  readonly version: string;
  readonly message: string;
  readonly states: readonly PackageRegistryState[];
}

async function registryStates(manifest: ReleaseManifest, input: PrepareInput): Promise<PackageRegistryState[]> {
  const states: PackageRegistryState[] = [];
  for (const item of manifest.packages) {
    states.push({ name: item.name, version: item.version, integrity: item.integrity, ...await input.registry(item.name, item.version) });
  }
  return states;
}

async function verifiedRebuild(input: PrepareInput): Promise<ReleaseManifest> {
  const tested = await readManifest(input.tested);
  if (tested.source !== input.source) fail(`the tested archives have the source ${tested.source}, not ${input.source}`);
  const differences = compareArchives(input.tested, input.rebuilt);
  if (differences.length > 0) fail(`the rebuild differs from the tested archives: ${differences.join(", ")}`);
  return buildManifest(input.rebuilt, input.source, input.root ?? repositoryRoot);
}

async function emit(from: string, output: string): Promise<void> {
  if ((await readdir(output)).length !== 0) fail("output directory must be empty");
  for (const name of await readdir(from)) await copyFile(join(from, name), join(output, name));
}

/** A release of this version already exists for another commit: nothing may be uploaded from this one. */
function settledElsewhere(manifest: ReleaseManifest, states: readonly PackageRegistryState[]): PreparedRelease {
  if (states.some(state => state.publishedIntegrity === undefined || state.latest !== state.version)) {
    fail(`v${manifest.version} is recorded for another commit and is not fully published: bump the version`);
  }
  return { ready: false, registered: false, record: false, release: false, version: manifest.version,
    message: "Nothing to release: every version is already published and latest.", states };
}

function mixed(manifest: ReleaseManifest, states: readonly PackageRegistryState[]): PreparedRelease | undefined {
  if (manifest.packages.every(item => item.version === manifest.version)) return undefined;
  return { ready: false, registered: false, record: false, release: false, version: manifest.version,
    message: "Not a release: the released packages do not share one version. Run pnpm release:version.", states };
}

export async function prepareRelease(input: PrepareInput): Promise<PreparedRelease> {
  const manifest = await verifiedRebuild(input);
  const present = await lstat(input.recorded).then(status => status.isDirectory(), () => false);
  const states = await registryStates(manifest, input);
  const separate = mixed(manifest, states);
  if (separate !== undefined) {
    if (input.eventName === "workflow_dispatch") fail(separate.message);
    await emit(input.rebuilt, input.output);
    return separate;
  }
  const recorded = present ? await readRecordedRelease(input.recorded) : undefined;
  if (recorded !== undefined && recorded.source !== input.source) {
    await emit(input.rebuilt, input.output);
    return settledElsewhere(manifest, states);
  }
  if (recorded !== undefined) {
    const differences = compareArchives(input.recorded, input.rebuilt);
    if (differences.length > 0) fail(`the rebuild differs from the release assets: ${differences.join(", ")}`);
  }
  // Every path that can reach the publisher ends here: a new release, a retry from
  // the recorded assets, an automatic or a manual run. Refuse before anything is handed on.
  const publishable = recorded === undefined ? input.rebuilt : input.recorded;
  await checkPublishablePeers(publishable, manifest);
  await emit(publishable, input.output);
  const decision: ReleaseDecision = releaseDecision(states);
  if (decision.unreleased.length > 0 && input.eventName === "workflow_dispatch") fail(decision.message);
  const create = recorded === undefined && decision.ready;
  return { ready: decision.ready, registered: decision.registered, record: create, release: recorded !== undefined || create,
    version: manifest.version, message: decision.message, states };
}

const registryUrl = "https://registry.npmjs.org/";
const executor = createProcessExecutor(createNodeProcessAdapter());

/** npm answers E404 for an absent package or version; anything else is a real failure. */
async function view(spec: string, field: string): Promise<unknown> {
  const result = await executor.run({ command: "npm", args: ["view", spec, field, "--json", `--registry=${registryUrl}`],
    cwd: rootPath(repositoryRoot), timeoutMs: 60_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
  if (result.exitCode !== 0 || result.signal !== null) {
    if (result.exitCode === 1 && result.signal === null && /^npm (?:ERR!|error) code E404\r?$/mu.test(result.stderr)) return undefined;
    fail("registry view failed for " + spec + " / " + field);
  }
  return result.stdout.trim() === "" ? undefined : JSON.parse(result.stdout);
}

async function npmState(name: string, version: string): Promise<RegistryState> {
  const packageExists = await view(name, "name") !== undefined;
  const published = packageExists ? await view(`${name}@${version}`, "dist.integrity") : undefined;
  const latest = packageExists ? await view(name, "dist-tags.latest") : undefined;
  return { packageExists, publishedIntegrity: typeof published === "string" ? published : undefined,
    latest: typeof latest === "string" ? latest : undefined };
}

function summary(result: PreparedRelease): string {
  const shown = (state: PackageRegistryState): string => !state.packageExists ? "package missing"
    : state.publishedIntegrity === undefined ? "absent" : state.publishedIntegrity === state.integrity ? "published" : "other bytes";
  return ["| Package | Version | On npm | latest |", "| --- | --- | --- | --- |",
    ...result.states.map(state => `| ${state.name} | ${state.version} | ${shown(state)} | ${state.latest ?? "-"} |`),
    "", result.message].join("\n");
}

async function main(): Promise<void> {
  const [tested, rebuilt, recorded, output] = process.argv.slice(2);
  if (tested === undefined || rebuilt === undefined || recorded === undefined || output === undefined) {
    fail("usage: prepare.ts <tested-dir> <rebuilt-dir> <recorded-dir> <empty-output-dir>");
  }
  const source = env["GITHUB_SHA"];
  if (source === undefined) fail("GITHUB_SHA must name the exact release source");
  const result = await prepareRelease({ tested: resolve(tested), rebuilt: resolve(rebuilt), recorded: resolve(recorded),
    output: resolve(output), source, eventName: env["GITHUB_EVENT_NAME"], registry: npmState });
  const text = summary(result);
  console.log(text);
  if (env["GITHUB_STEP_SUMMARY"] !== undefined) await writeFile(env["GITHUB_STEP_SUMMARY"], `${text}\n`, { flag: "a" });
  if (env["GITHUB_OUTPUT"] !== undefined) {
    await writeFile(env["GITHUB_OUTPUT"], [`ready=${result.ready}`, `registered=${result.registered}`,
      `record=${result.record}`, `release=${result.release}`, `version=${result.version}`, ""].join("\n"), { flag: "a" });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
