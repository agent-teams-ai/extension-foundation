import { appendFileSync, lstatSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { InputLeaf } from "@agent-teams/ci-input-proof";
import { createProcessExecutor, PROCESS_CAPTURE_LIMIT_BYTES } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { notesDesktopProfiles, selectAll, selectProfiles, type Selections } from "./selection.ts";

const processExecutor = createProcessExecutor(createNodeProcessAdapter());
const commit = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{40}$/.test(value) && !/^0+$/.test(value);
const events = new Set(["pull_request", "push", "merge_group"]);
const controls = [
  "architecture/checks/plugin-qualification/input-map.ts",
  "architecture/checks/plugin-qualification/selection.ts",
  "architecture/checks/plugin-qualification/select.ts",
  "architecture/checks/plugin-qualification/qualification-profile.ts",
  "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
];
async function git(repository: string, args: readonly string[]): Promise<string> {
  const result = await processExecutor.run({
    command: "git", args: ["--no-pager", "--no-optional-locks", "--no-replace-objects",
      "-c", "core.fsmonitor=false", "-c", "diff.external=", ...args],
    cwd: repository, timeoutMs: 30_000, strictUtf8: true,
    maxCaptureBytesTotal: PROCESS_CAPTURE_LIMIT_BYTES,
  });
  if (result.exitCode !== 0 || result.signal !== null) throw new Error("git command failed");
  return result.stdout;
}
async function revision(repository: string, value: string): Promise<string> {
  const resolved = (await git(repository, ["rev-parse", "--verify", "--end-of-options", value + "^{commit}"])).trim();
  if (!commit(resolved) || resolved !== value) throw new Error("unavailable revision");
  return resolved;
}
export async function readTree(repository: string, revisionId: string): Promise<readonly InputLeaf[]> {
  if (!commit(revisionId)) throw new Error("invalid revision");
  const encoded = await git(repository, ["ls-tree", "-r", "-z", "--full-tree", revisionId]);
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
  readonly mode?: string;
  readonly repository: string;
  readonly event: string;
  readonly base: string;
  readonly head: string;
}
export interface SelectionReport {
  readonly schemaVersion: 1;
  readonly mode?: "notes-desktop";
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

function explicitMode(input: SelectionInput): "notes-desktop" | undefined {
  if (input.mode === undefined) {
    if (input.event === "workflow_dispatch") throw new Error("missing explicit qualification mode");
    return undefined;
  }
  if (input.mode !== "notes-desktop" || input.event !== "workflow_dispatch") {
    throw new Error("unsupported explicit qualification mode or event");
  }
  return input.mode;
}

/** Complete immutable Git inventories; no PR pagination or latest-commit shortcut. */
export async function selectRepository(input: SelectionInput): Promise<SelectionReport> {
  const mode = explicitMode(input);
  const captured = { repository: input.repository, event: input.event, base: input.base, head: input.head };
  let stage = "input";
  try {
    if ((mode === undefined && !events.has(captured.event)) || !commit(captured.base) || !commit(captured.head)) throw new Error("unknown event or revision");
    stage = "checkout-directory";
    const repository = realpathSync(captured.repository);
    const reportedRoot = (await git(repository, ["rev-parse", "--show-toplevel"])).trim();
    // realpath spelling is not unique on Windows. Compare the directory's
    // native identity, not guessed casing, separators or a shortened pathname.
    const requested = statSync(repository, { bigint: true });
    const reported = statSync(reportedRoot, { bigint: true });
    if (!requested.isDirectory() || !reported.isDirectory() || requested.ino === 0n ||
        requested.dev !== reported.dev || requested.ino !== reported.ino) throw new Error("wrong candidate directory");
    stage = "checkout-head";
    if ((await git(repository, ["rev-parse", "HEAD"])).trim() !== captured.head) throw new Error("wrong candidate checkout");
    stage = "source-revisions";
    await revision(repository, captured.base);
    await revision(repository, captured.head);
    let comparisonBase = captured.base;
    stage = "comparison-base";
    if (mode === undefined && captured.event !== "push") {
      const bases = (await git(repository, ["merge-base", "--all", "--", captured.base, captured.head])).trim().split("\n");
      const onlyBase = bases[0];
      if (bases.length !== 1 || !commit(onlyBase)) throw new Error("unknown merge base");
      comparisonBase = onlyBase;
    }
    stage = "before-tree";
    const before = await readTree(repository, comparisonBase);
    stage = "after-tree";
    const after = await readTree(repository, captured.head);
    stage = "profile-inputs";
    return { schemaVersion: 1, ...(mode === undefined ? {} : { mode }),
      event: captured.event, base: captured.base, head: captured.head, comparisonBase, trustedSourceSHA: null,
      profiles: mode === undefined ? selectProfiles(before, after) : notesDesktopProfiles() };
  } catch (error) {
    if (process.env.EF_PLUGIN_SELECTION_DIAGNOSTICS === "1") {
      const code = error instanceof Error && "code" in error && typeof error.code === "string"
        && /^[A-Za-z0-9_-]{1,64}$/.test(error.code) ? error.code : null;
      process.stderr.write(JSON.stringify({ diagnostic: "plugin-selection-refused", stage, code }) + "\n");
    }
    if (mode !== undefined) throw error;
    return fallback(captured, "input-unavailable-or-unsupported");
  }
}

/** The caller installs the trusted base lock and runs before any candidate code. */
export async function assertTrustedSource(trustedRoot: string, trustedSourceSHA: string): Promise<void> {
  if (!commit(trustedSourceSHA) || (await git(trustedRoot, ["rev-parse", "HEAD"])).trim() !== trustedSourceSHA) {
    throw new Error("wrong trusted source");
  }
  for (const path of controls) {
    const absolute = join(trustedRoot, path);
    if (!lstatSync(absolute).isFile()) throw new Error("untrusted control file");
    // Git compares raw blob identities without filters or text normalization.
    const actual = (await git(trustedRoot, ["hash-object", "--no-filters", "--", absolute])).trim();
    const expected = (await git(trustedRoot, ["rev-parse", "--verify", "--end-of-options", trustedSourceSHA + ":" + path])).trim();
    if (!commit(actual) || !commit(expected) || actual !== expected) throw new Error("untrusted control file");
  }
}

async function main(): Promise<void> {
  const input = {
    ...(process.env.EF_PLUGIN_MODE === undefined ? {} : { mode: process.env.EF_PLUGIN_MODE }),
    repository: process.env.EF_PLUGIN_REPOSITORY ?? "",
    event: process.env.EF_PLUGIN_EVENT ?? "",
    base: process.env.EF_PLUGIN_BASE ?? "",
    head: process.env.EF_PLUGIN_HEAD ?? "",
  };
  const mode = explicitMode(input);
  let report: SelectionReport;
  try {
    // Comparison BASE may be an unreviewed feature-branch predecessor. The
    // workflow supplies a separate protected source identity; never infer it.
    const trustedSourceSHA = process.env.EF_PLUGIN_TRUSTED_SHA;
    if (!commit(trustedSourceSHA)) throw new Error("missing trusted source identity");
    await assertTrustedSource(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), trustedSourceSHA);
    if (mode !== undefined && input.base !== trustedSourceSHA) throw new Error("explicit base must equal trusted source");
    report = { ...(await selectRepository(input)), trustedSourceSHA };
  } catch (error) {
    if (mode !== undefined) throw error;
    report = fallback(input, "trusted-source-unavailable");
  }
  process.stdout.write(JSON.stringify(report) + "\n");
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output,
    "native=" + report.profiles.native.selected + "\n" +
    "registry=" + report.profiles.registry.selected + "\n" +
    "desktop=" + report.profiles.desktop.selected + "\n" +
    "notes=" + report.profiles.notes.selected + "\n" +
    (report.mode === undefined ? "" : "mode=" + report.mode + "\n") +
    "report=" + JSON.stringify(report) + "\n");
}
// Runtime entry identity survives directory aliases and macOS temporary paths.
if (import.meta.main) await main();
