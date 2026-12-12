// Selects the admitted package archives from a completed qualification run and
// writes the manifest that the shared npm publisher consumes (ADR-0020).
//
//   node architecture/tooling/npm-release/prepare.ts <qualified-artifact-dir> <empty-output-dir>
//
// It never packs again: every archive must equal the bytes bound in the
// package evidence policy, or the release stops before any registry request.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, lstat, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";
import { qualificationPackages, qualificationRepository, qualifiedArchiveName } from "../../checks/admission-evidence/qualification-profile.ts";

interface ReleasePackage { readonly name: string; readonly version: string; readonly file: string; readonly sha256: string; readonly integrity: string }
interface RegistryState { readonly name: string; readonly version: string; readonly exists: boolean; readonly published: boolean; readonly latest: string | undefined }

const root = fileURLToPath(new URL("../../..", import.meta.url));
const registry = "https://registry.npmjs.org/";
const repositoryUrl = `git+https://github.com/${qualificationRepository}.git`;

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
function view(spec: string, field: string): unknown {
  try {
    const output = execFileSync("npm", ["view", spec, field, "--json", `--registry=${registry}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
    return output.trim() === "" ? undefined : JSON.parse(output);
  } catch (error) {
    const stderr = String((error as { stderr?: unknown }).stderr ?? "");
    if (/\bE404\b/u.test(stderr)) return undefined;
    throw error;
  }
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
  const states: RegistryState[] = [];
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
    const packed = record(JSON.parse(execFileSync("tar", ["-xOzf", archive, "package/package.json"], { encoding: "utf8" })), `${file} manifest`);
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

    const exists = view(name, "name") !== undefined;
    const publishedIntegrity = exists ? view(`${name}@${version}`, "dist.integrity") : undefined;
    if (publishedIntegrity !== undefined && publishedIntegrity !== integrity) {
      fail(`${name}@${version} is already published with different bytes`);
    }
    const latest = exists ? view(name, "dist-tags.latest") : undefined;
    states.push({ name, version, exists, published: publishedIntegrity !== undefined,
      latest: typeof latest === "string" ? latest : undefined });
  }

  await writeFile(join(output, "release.json"),
    `${JSON.stringify({ schemaVersion: 1, repository: qualificationRepository, source, packages }, null, 2)}\n`);
  const bootstrap = states.filter(state => !state.exists).map(state => state.name);
  const pending = states.some(state => !state.published || state.latest !== state.version);
  const ready = bootstrap.length === 0 && pending;
  const summary = [
    "| Package | Version | On npm | latest |", "| --- | --- | --- | --- |",
    ...states.map(state => `| ${state.name} | ${state.version} | ${state.published ? "published" : state.exists ? "absent" : "package missing"} | ${state.latest ?? "-"} |`),
    "", bootstrap.length === 0 ? (ready ? "Release is ready to publish or promote." : "Every version is already published and latest.")
      : `First publication of ${bootstrap.join(", ")} needs the owner bootstrap from docs/architecture/package-releases.md.`,
  ].join("\n");
  console.log(summary);
  if (env["GITHUB_STEP_SUMMARY"] !== undefined) await writeFile(env["GITHUB_STEP_SUMMARY"], `${summary}\n`, { flag: "a" });
  if (env["GITHUB_OUTPUT"] !== undefined) {
    await writeFile(env["GITHUB_OUTPUT"], `ready=${ready}\nregistered=${bootstrap.length === 0}\n`, { flag: "a" });
  }
}

await main();
