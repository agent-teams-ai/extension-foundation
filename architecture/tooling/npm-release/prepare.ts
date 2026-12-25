// Selects the admitted package archives from a completed qualification run and
// writes the manifest that the shared npm publisher consumes (ADR-0020).
//
//   node architecture/tooling/npm-release/prepare.ts <qualified-artifact-dir> <empty-output-dir>
//
// It never packs again: every archive must equal the bytes bound in the
// package evidence policy, or the release stops before any registry request.
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { createHash } from "node:crypto";
import { copyFile, lstat, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";
import { qualificationPackages, qualificationRepository, qualifiedArchiveName } from "../../checks/plugin-qualification/qualification-profile.ts";
import { releaseDecision, type PackageRegistryState } from "./release-decision.ts";

interface ReleasePackage { readonly name: string; readonly version: string; readonly file: string; readonly sha256: string; readonly integrity: string }

const root = fileURLToPath(new URL("../../..", import.meta.url));
const registry = "https://registry.npmjs.org/";
const repositoryUrl = `git+https://github.com/${qualificationRepository}.git`;
const executor = createProcessExecutor(createNodeProcessAdapter());

function fail(message: string): never {
  throw new Error(`npm-release: ${message}`);
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`${label} must be a JSON object`);
  return value as Record<string, unknown>;
}

async function findArchive(directory: string, name: string): Promise<string> {
  const found: string[] = [];
  const visit = async (path: string): Promise<void> => {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) await visit(child);
      else if (entry.name === name) {
        if (!entry.isFile()) fail(`${name} is not a regular file`);
        found.push(child);
      }
    }
  };
  await visit(directory);
  if (found.length !== 1) fail(`expected exactly one ${name} in the qualified artifact, found ${found.length}`);
  return found[0]!;
}

/** npm answers E404 for an absent package or version; anything else is a real failure. */
async function view(spec: string, field: string): Promise<unknown> {
  const result = await executor.run({ command: "npm", args: ["view", spec, field, "--json", `--registry=${registry}`],
    cwd: root, timeoutMs: 60_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
  if (result.exitCode !== 0 || result.signal !== null) {
    if (result.exitCode === 1 && result.signal === null && /^npm (?:ERR!|error) code E404\r?$/mu.test(result.stderr)) return undefined;
    fail("registry view failed for " + spec + " / " + field);
  }
  return result.stdout.trim() === "" ? undefined : JSON.parse(result.stdout);
}

async function main(): Promise<void> {
  const [input, output] = process.argv.slice(2);
  if (input === undefined || output === undefined) fail("usage: prepare.ts <qualified-artifact-dir> <empty-output-dir>");
  const source = env["GITHUB_SHA"];
  if (source === undefined || !/^[0-9a-f]{40}$/u.test(source)) fail("GITHUB_SHA must name the exact release source");
  if ((await readdir(resolve(output))).length !== 0) fail("output directory must be empty");
  const policy = record(JSON.parse(await readFile(join(root, "architecture/package-evidence-policy.json"), "utf8")), "policy");
  const entries = Array.isArray(policy["packages"]) ? policy["packages"].map(entry => record(entry, "policy entry")) : fail("policy has no packages");

  const packages: ReleasePackage[] = [];
  const states: PackageRegistryState[] = [];
  for (const selected of qualificationPackages) {
    const manifest = record(JSON.parse(await readFile(join(root, selected.packageRoot, "package.json"), "utf8")), selected.packageRoot);
    const name = manifest["name"];
    const version = manifest["version"];
    if (typeof name !== "string" || typeof version !== "string") fail(`${selected.packageRoot} has no name or version`);
    const file = qualifiedArchiveName(selected.packageRoot);
    const admitted = entries.find(entry => entry["packageId"] === selected.packageId);
    if (admitted === undefined || admitted["artifactName"] !== file) fail(`${selected.packageId} is not admitted as ${file}`);
    const archive = await findArchive(resolve(input), file);
    if ((await lstat(archive)).size > 100 * 1024 * 1024) fail(`${file} exceeds 100 MiB`);
    const bytes = await readFile(archive);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (admitted["artifactSha256"] !== `sha256:${sha256}`) fail(`${file} differs from the admitted archive bytes`);
    const unpacked = await executor.run({ command: "tar", args: ["-xOzf", archive, "package/package.json"],
      cwd: root, timeoutMs: 30_000, strictUtf8: true, maxCaptureBytesTotal: 1024 * 1024 });
    if (unpacked.exitCode !== 0 || unpacked.signal !== null) fail(`${file} manifest extraction failed`);
    const packed = record(JSON.parse(unpacked.stdout), `${file} manifest`);
    const repository = record(packed["repository"], `${file} repository`);
    if (packed["name"] !== name || packed["version"] !== version || Object.hasOwn(packed, "private")
        || repository["url"] !== repositoryUrl || repository["directory"] !== selected.packageRoot) {
      fail(`${file} does not carry the source package identity ${name}@${version}`);
    }
    for (const [dependency, range] of Object.entries(record(packed["dependencies"] ?? {}, `${file} dependencies`))) {
      if (typeof range !== "string" || range.startsWith("workspace:") || range.startsWith("catalog:")) {
        fail(`${file} keeps an unresolved dependency ${dependency}@${String(range)}`);
      }
    }
    await copyFile(archive, join(output, file));
    const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    packages.push({ name, version, file, sha256, integrity });

    const packageExists = await view(name, "name") !== undefined;
    const published = packageExists ? await view(`${name}@${version}`, "dist.integrity") : undefined;
    const latest = packageExists ? await view(name, "dist-tags.latest") : undefined;
    states.push({ name, version, integrity, packageExists,
      publishedIntegrity: typeof published === "string" ? published : undefined,
      latest: typeof latest === "string" ? latest : undefined });
  }

  await writeFile(join(output, "release.json"),
    `${JSON.stringify({ schemaVersion: 1, repository: qualificationRepository, source, packages }, null, 2)}\n`);
  const decision = releaseDecision(states);
  const shown = (state: PackageRegistryState): string => !state.packageExists ? "package missing"
    : state.publishedIntegrity === undefined ? "absent" : state.publishedIntegrity === state.integrity ? "published" : "other bytes";
  const summary = [
    "| Package | Version | On npm | latest |", "| --- | --- | --- | --- |",
    ...states.map(state => `| ${state.name} | ${state.version} | ${shown(state)} | ${state.latest ?? "-"} |`),
    "", decision.message,
  ].join("\n");
  console.log(summary);
  if (env["GITHUB_STEP_SUMMARY"] !== undefined) await writeFile(env["GITHUB_STEP_SUMMARY"], `${summary}\n`, { flag: "a" });
  // An explicit release request cannot be satisfied while a version changed bytes.
  if (decision.unreleased.length > 0 && env["GITHUB_EVENT_NAME"] === "workflow_dispatch") fail(decision.message);
  if (env["GITHUB_OUTPUT"] !== undefined) {
    await writeFile(env["GITHUB_OUTPUT"], `ready=${decision.ready}\nregistered=${decision.registered}\n`, { flag: "a" });
  }
}

await main();
