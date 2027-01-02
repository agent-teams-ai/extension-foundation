// Released API baselines and changelogs are written only by the Changesets
// version step (`pnpm release:version`). A feature change that edits them could
// hide an API change from the public API check, so a pull request may change
// them only together with that package's version (ADR-0020). The first baseline
// of a package is admitted once outside a release, because it records the API
// the already published version ships and no earlier baseline exists to edit.
//
//   node architecture/checks/release-owned-files.ts <base-commit>
import { fileURLToPath } from "node:url";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { parseStrictJson } from "./strict-json.mjs";

export interface ChangedFile { readonly status: string; readonly path: string }

const releaseOwned = /^(?:architecture\/public-api\/([a-z0-9-]+)\.json|packages\/([a-z0-9-]+)\/CHANGELOG\.md)$/u;

export function releaseOwnedErrors(changes: readonly ChangedFile[], versionChanged: (packageName: string) => boolean,
  baselineAtBase: (packageName: string) => boolean = () => true): string[] {
  const errors: string[] = [];
  for (const { status, path } of changes) {
    const match = releaseOwned.exec(path);
    if (match === null) continue;
    const packageName = match[1] ?? match[2]!;
    const baseline = match[1];
    if (status === "D") errors.push(`${path}: a release-owned file cannot be deleted`);
    else if (baseline !== undefined && status === "A" && !baselineAtBase(packageName)) continue;
    else if (!versionChanged(packageName)) {
      errors.push(`${path}: changes only in a release with a new packages/${packageName}/package.json version`);
    }
  }
  return errors;
}

const executor = createProcessExecutor(createNodeProcessAdapter());
const commitSha = /^[0-9a-f]{40}$/u;
const exactVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

async function git(repository: string, args: readonly string[]): Promise<string> {
  const result = await executor.run({ command: "git", args, cwd: repository,
    timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
  if (result.exitCode !== 0 || result.signal !== null) throw new Error("release guard: git command failed");
  return result.stdout;
}

async function resolveCommit(repository: string, revision: string): Promise<string> {
  if (revision !== "HEAD" && !commitSha.test(revision)) throw new Error("release guard: invalid revision");
  const commit = (await git(repository, ["rev-parse", "--verify", revision + "^{commit}"])).trim();
  if (!commitSha.test(commit)) throw new Error("release guard: invalid commit identity");
  return commit;
}

async function versionAt(repository: string, commit: string, packageName: string, required: boolean): Promise<string | undefined> {
  const path = "packages/" + packageName + "/package.json";
  // Only a successful exact tree lookup can prove absence. A failed Git
  // command, invalid revision, malformed JSON or invalid version is not absence.
  const listing = await git(repository, ["ls-tree", "-z", "--full-tree", commit, "--", path]);
  if (listing === "") {
    if (required) throw new Error("release guard: required manifest is absent: " + path);
    return undefined;
  }
  const entry = /^(?:100644|100755) blob ([0-9a-f]{40})\t([^\0]+)\0$/u.exec(listing);
  if (entry === null || entry[1] === undefined || entry[2] !== path) throw new Error("release guard: invalid manifest tree entry");
  const manifest = parseStrictJson(await git(repository, ["cat-file", "blob", entry[1]]));
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest) ||
      !("version" in manifest) || typeof manifest.version !== "string" || !exactVersion.test(manifest.version)) {
    throw new Error("release guard: invalid manifest version: " + path);
  }
  return manifest.version;
}

function parseChanges(output: string): ChangedFile[] {
  if (output === "") return [];
  if (!output.endsWith("\0")) throw new Error("release guard: incomplete Git diff");
  const parts = output.slice(0, -1).split("\0");
  if (parts.length % 2 !== 0) throw new Error("release guard: invalid Git diff");
  const changes: ChangedFile[] = [];
  for (let offset = 0; offset < parts.length; offset += 2) {
    const status = parts[offset], path = parts[offset + 1];
    if (status === undefined || status.length === 0 || path === undefined || path.length === 0) {
      throw new Error("release guard: invalid Git diff record");
    }
    changes.push({ status, path });
  }
  return changes;
}

/** Inspect the real committed version identities, never a mutable worktree. */
export async function releaseOwnedErrorsForRevisions(repository: string, base: string, head = "HEAD"): Promise<string[]> {
  const before = await resolveCommit(repository, base);
  const after = await resolveCommit(repository, head);
  const changes = parseChanges(await git(repository, ["diff", "--name-status", "-z", "--no-renames", before, after, "--"]));
  const packages = new Set<string>();
  for (const change of changes) {
    const match = releaseOwned.exec(change.path);
    const name = match?.[1] ?? match?.[2];
    if (name !== undefined && change.status !== "D") packages.add(name);
  }
  const changedVersions = new Set<string>();
  const baselinesAtBase = new Set<string>();
  for (const name of packages) {
    const previous = await versionAt(repository, before, name, false);
    const current = await versionAt(repository, after, name, true);
    if (current !== previous) changedVersions.add(name);
    if ((await git(repository, ["ls-tree", "-z", "--full-tree", before, "--", "architecture/public-api/" + name + ".json"])) !== "") {
      baselinesAtBase.add(name);
    }
  }
  return releaseOwnedErrors(changes, name => changedVersions.has(name), name => baselinesAtBase.has(name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  if (base === undefined || !commitSha.test(base)) throw new Error("usage: release-owned-files.ts <base-commit-sha>");
  const errors = await releaseOwnedErrorsForRevisions(process.cwd(), base);
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("Release-owned files changed only with their package versions.");
}
