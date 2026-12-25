// The record of a release: the assets of its GitHub Release, which the workflow
// downloads with `gh`. A recorded asset is only read and checked, never replaced.
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fail, manifestFile, record, sha256Of, type ReleaseManifest, type ReleasePackage } from "./release-manifest.ts";

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || value === "") fail(`${label} must be a non-empty string`);
  return value;
}

function recordedPackage(value: unknown): ReleasePackage {
  const item = record(value, "release.json package");
  const size = item["size"];
  if (typeof size !== "number") fail("release.json package size must be a number");
  const file = text(item["file"], "file");
  if (file !== join(file) || file.includes("/") || !file.endsWith(".tgz")) fail(`${file} is not a plain archive name`);
  return { name: text(item["name"], "name"), version: text(item["version"], "version"), file, size,
    sha256: text(item["sha256"], "sha256"), integrity: text(item["integrity"], "integrity") };
}

export async function readManifest(directory: string): Promise<ReleaseManifest> {
  const value = record(JSON.parse(await readFile(join(directory, manifestFile), "utf8")), manifestFile);
  const packages = value["packages"];
  if (value["schemaVersion"] !== 1 || !Array.isArray(packages)) fail("release.json is not a release manifest");
  return { schemaVersion: 1, repository: text(value["repository"], "repository"), source: text(value["source"], "source"),
    version: text(value["version"], "version"), node: text(value["node"], "node"), pnpm: text(value["pnpm"], "pnpm"),
    packages: packages.map(recordedPackage) };
}

/** The assets must be exactly what their release.json lists, byte for byte. */
export async function readRecordedRelease(directory: string): Promise<ReleaseManifest> {
  const manifest = await readManifest(directory);
  for (const item of manifest.packages) {
    const path = join(directory, item.file);
    const status = await lstat(path).catch(() => fail(`the release asset ${item.file} is missing`));
    if (!status.isFile()) fail(`the release asset ${item.file} is not a regular file`);
    const bytes = await readFile(path);
    if (bytes.length !== item.size || sha256Of(bytes) !== item.sha256) fail(`${item.file} does not match the sha256 of its release.json`);
  }
  const listed = new Set([manifestFile, ...manifest.packages.map(item => item.file)]);
  const extra = (await readdir(directory)).filter(name => !listed.has(name));
  if (extra.length > 0) fail(`the release has assets that release.json does not list: ${extra.join(", ")}`);
  return manifest;
}
