import { execFileSync } from "node:child_process";
import { appendFileSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { InputLeaf } from "@agent-teams/ci-input-proof";
import { selectAll, selectProfiles, type Selections } from "./selection.ts";

const commit = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{40}$/.test(value) && !/^0+$/.test(value);
const events = new Set(["pull_request", "push", "merge_group"]);
const controls = [
  "architecture/checks/plugin-qualification/input-map.ts",
  "architecture/checks/plugin-qualification/selection.ts",
  "architecture/checks/plugin-qualification/select.ts",
  "architecture/checks/admission-evidence/qualification-profile.ts",
  "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
];
function git(repository: string, args: readonly string[]): Buffer {
  return execFileSync("git", ["--no-pager", "--no-optional-locks", "--no-replace-objects",
    "-c", "core.fsmonitor=false", "-c", "diff.external=", ...args],
  { cwd: repository, timeout: 30_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
}
function text(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
function revision(repository: string, value: string): string {
  const resolved = text(git(repository, ["rev-parse", "--verify", "--end-of-options", value + "^{commit}"])).trim();
  if (!commit(resolved) || resolved !== value) throw new Error("unavailable revision");
  return resolved;
}
export function readTree(repository: string, revisionId: string): readonly InputLeaf[] {
  if (!commit(revisionId)) throw new Error("invalid revision");
  const encoded = text(git(repository, ["ls-tree", "-r", "-z", "--full-tree", revisionId]));
  if (!encoded.endsWith("\0")) throw new Error("incomplete tree");
  const records = encoded.slice(0, -1).split("\0");
  if (records.length > 65_536) throw new Error("tree limit");
  return records.map((record): InputLeaf => {
    const match = /^([0-9]{6}) (blob|commit) ([0-9a-f]{40})\t([\s\S]+)$/.exec(record);
    if (!match) throw new Error("invalid tree entry");
    const [, mode, type, content, path] = match;
    if (path === undefined || content === undefined) throw new Error("incomplete tree entry");
    if (type !== "blob" || (mode !== "100644" && mode !== "100755")) throw new Error("unsupported tree entry");
    return { path, type: "file", mode, membership: "closed", content };
  });
}

export interface SelectionInput {
  readonly repository: string;
  readonly event: string;
  readonly base: string;
  readonly head: string;
}
export interface SelectionReport {
  readonly schemaVersion: 1;
  readonly event: string | null;
  readonly base: string | null;
  readonly head: string | null;
  readonly comparisonBase: string | null;
  readonly trustedSourceSHA: string | null;
  readonly profiles: Selections;
}
export function fallback(input: Partial<SelectionInput>, reason: string): SelectionReport {
  return { schemaVersion: 1, event: input.event && events.has(input.event) ? input.event : null,
    base: commit(input.base) ? input.base : null, head: commit(input.head) ? input.head : null,
    comparisonBase: null, trustedSourceSHA: null, profiles: selectAll(reason) };
}

/** Complete immutable Git inventories; no PR pagination or latest-commit shortcut. */
export function selectRepository(input: SelectionInput): SelectionReport {
  try {
    if (!events.has(input.event) || !commit(input.base) || !commit(input.head)) throw new Error("unknown event or revision");
    const repository = realpathSync(input.repository);
    if (realpathSync(text(git(repository, ["rev-parse", "--show-toplevel"])).trim()) !== repository ||
        text(git(repository, ["rev-parse", "HEAD"])).trim() !== input.head) throw new Error("wrong candidate checkout");
    revision(repository, input.base);
    revision(repository, input.head);
    let comparisonBase = input.base;
    if (input.event !== "push") {
      const bases = text(git(repository, ["merge-base", "--all", "--", input.base, input.head])).trim().split("\n");
      const onlyBase = bases[0];
      if (bases.length !== 1 || !commit(onlyBase)) throw new Error("unknown merge base");
      comparisonBase = onlyBase;
    }
    const before = readTree(repository, comparisonBase);
    const after = readTree(repository, input.head);
    return { schemaVersion: 1, event: input.event, base: input.base, head: input.head,
      comparisonBase, trustedSourceSHA: null, profiles: selectProfiles(before, after) };
  } catch {
    return fallback(input, "input-unavailable-or-unsupported");
  }
}

/** The caller installs the trusted base lock and runs before any candidate code. */
export function assertTrustedSource(trustedRoot: string, trustedSourceSHA: string): void {
  if (!commit(trustedSourceSHA) || text(git(trustedRoot, ["rev-parse", "HEAD"])).trim() !== trustedSourceSHA) {
    throw new Error("wrong trusted source");
  }
  for (const path of controls) {
    const absolute = join(trustedRoot, path);
    if (!lstatSync(absolute).isFile() ||
        !readFileSync(absolute).equals(git(trustedRoot, ["show", trustedSourceSHA + ":" + path]))) throw new Error("untrusted control file");
  }
}

function main(): void {
  const input = {
    repository: process.env.EF_PLUGIN_REPOSITORY ?? "",
    event: process.env.EF_PLUGIN_EVENT ?? "",
    base: process.env.EF_PLUGIN_BASE ?? "",
    head: process.env.EF_PLUGIN_HEAD ?? "",
  };
  let report: SelectionReport;
  try {
    // Comparison BASE may be an unreviewed feature-branch predecessor. The
    // workflow supplies a separate protected source identity; never infer it.
    const trustedSourceSHA = process.env.EF_PLUGIN_TRUSTED_SHA;
    if (!commit(trustedSourceSHA)) throw new Error("missing trusted source identity");
    assertTrustedSource(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), trustedSourceSHA);
    report = { ...selectRepository(input), trustedSourceSHA };
  } catch {
    report = fallback(input, "trusted-source-unavailable");
  }
  process.stdout.write(JSON.stringify(report) + "\n");
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output,
    "native=" + report.profiles.native.selected + "\n" +
    "registry=" + report.profiles.registry.selected + "\n" +
    "desktop=" + report.profiles.desktop.selected + "\n" +
    "report=" + JSON.stringify(report) + "\n");
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
